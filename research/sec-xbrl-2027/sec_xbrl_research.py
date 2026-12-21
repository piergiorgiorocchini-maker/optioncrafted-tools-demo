#!/usr/bin/env python3
"""Read-only SEC XBRL research: taxonomy delta + notes candidate audit.

No network, no Google Sheets, no updates to canonical facts. Inputs are official
FASB US-GAAP ZIP packages and SEC Financial Statement and Notes ZIP packages.
Only use notes results as a review queue; they are not normalized fundamentals.
"""
import argparse
import collections
import csv
import hashlib
import io
import json
import re
import xml.etree.ElementTree as ET
import zipfile
from decimal import Decimal, InvalidOperation
from datetime import date
from pathlib import Path

XS = "{http://www.w3.org/2001/XMLSchema}"
XL = "{http://www.w3.org/1999/xlink}"
LB = "{http://www.xbrl.org/2003/linkbase}"
XI = "{http://www.xbrl.org/2003/instance}"
PILOT = {"320193": "AAPL", "789019": "MSFT", "34088": "XOM",
         "2115436": "XOM", "104169": "WMT", "19617": "JPM"}
FORMS = {"10-K", "10-K/A", "10-Q", "10-Q/A", "20-F", "20-F/A", "40-F", "40-F/A"}
# Seeded from both existing SEC backfill/FDVE mappings. Names are audit targets,
# not a declaration that all aliases have identical accounting meaning.
WATCH = {
    "revenue": [
        "RevenueFromContractWithCustomerExcludingAssessedTax",
        "RevenueFromContractWithCustomerIncludingAssessedTax",
        "Revenues",
        "SalesRevenueNet",
        "Revenue"
    ],
    "netIncome": [
        "NetIncomeLoss",
        "ProfitLoss"
    ],
    "operatingIncome": [
        "OperatingIncomeLoss",
        "OperatingProfitLoss"
    ],
    "cashFromOperations": [
        "NetCashProvidedByUsedInOperatingActivities",
        "CashFlowsFromUsedInOperatingActivities",
        "CashFlowsFromOperatingActivities"
    ],
    "capex": [
        "PaymentsToAcquirePropertyPlantAndEquipment",
        "PaymentsForPropertyPlantAndEquipment",
        "PurchaseOfPropertyPlantAndEquipment",
        "PaymentsToAcquireProductiveAssets",
        "PaymentsToAcquirePropertyPlantAndEquipmentAndIntangibleAssets",
        "PaymentsToAcquirePropertyPlantAndEquipmentAndIntangibles",
        "PurchasesOfPropertyPlantAndEquipment"
    ],
    "epsDiluted": [
        "EarningsPerShareDiluted",
        "EarningsPerShareDilutedIncludingExtraordinaryItems",
        "EarningsPerShareBasicAndDiluted",
        "DilutedEarningsLossPerShare",
        "BasicAndDilutedEarningsLossPerShare"
    ],
    "grossProfit": [
        "GrossProfit"
    ],
    "costOfRevenue": [
        "CostOfRevenue",
        "CostOfGoodsAndServicesSold",
        "CostOfSales"
    ],
    "depreciationAndAmortization": [
        "DepreciationDepletionAndAmortizationPropertyPlantAndEquipment",
        "DepreciationDepletionAndAmortization",
        "DepreciationAmortizationAndAccretionNet",
        "DepreciationAndAmortisationExpense",
        "DepreciationAndAmortization",
        "Depreciation",
        "AmortizationOfIntangibleAssets"
    ],
    "interestExpense": [
        "InterestExpense",
        "InterestExpenseNonoperating",
        "InterestExpenseNonOperating",
        "InterestAndDebtExpense",
        "InterestExpenseDebt",
        "InterestExpenseOperating"
    ],
    "dilutedShares": [
        "WeightedAverageNumberOfDilutedSharesOutstanding",
        "WeightedAverageNumberOfSharesOutstandingDiluted",
        "WeightedAverageNumberOfDilutedSharesOutstandingBasicAndDiluted"
    ],
    "cash": [
        "CashAndCashEquivalentsAtCarryingValue",
        "CashAndCashEquivalents"
    ],
    "currentAssets": [
        "AssetsCurrent",
        "CurrentAssets"
    ],
    "currentLiabilities": [
        "LiabilitiesCurrent",
        "CurrentLiabilities"
    ],
    "inventory": [
        "InventoryNet",
        "Inventories"
    ],
    "totalAssets": [
        "Assets",
        "TotalAssets"
    ],
    "totalLiabilities": [
        "Liabilities",
        "TotalLiabilities"
    ],
    "equity": [
        "StockholdersEquity",
        "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest",
        "Equity"
    ],
    "longTermDebt": [
        "LongTermDebtNoncurrent",
        "LongTermDebt"
    ],
    "shortTermDebt": [
        "LongTermDebtCurrent",
        "ShortTermBorrowings",
        "ShortTermDebtCurrent",
        "ShorttermBorrowings",
        "CurrentPortionOfLongTermDebt",
        "CommercialPapersIssued",
        "CommercialPaper"
    ]
}
FOCUS_PATTERN = re.compile(r"depreciat|amorti[sz]|deplet|interest.*expense|financecost|borrowingcost|expense.*disaggregat", re.I)


def digest(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def member(z, suffix):
    hits = [n for n in z.namelist() if n == suffix or n.endswith("/" + suffix)]
    # Core files have unique filenames; fail instead of silently using EBP.
    if len(hits) != 1:
        raise ValueError(f"{suffix}: expected one ZIP member, found {len(hits)}")
    return hits[0]


def xml(z, suffix):
    return ET.fromstring(z.read(member(z, suffix)))


def normalized_text(elem):
    return " ".join("".join(elem.itertext()).split())


def labels(z, suffix, role):
    root = xml(z, suffix)
    out = {}
    for link in root.findall(".//" + LB + "labelLink"):
        locs = collections.defaultdict(set)
        res = collections.defaultdict(set)
        for loc in link.findall(LB + "loc"):
            href = loc.get(XL + "href", "")
            if "#us-gaap_" in href:
                locs[loc.get(XL + "label")].add(href.split("#us-gaap_", 1)[1])
        for lab in link.findall(LB + "label"):
            if lab.get(XL + "role") == role:
                res[lab.get(XL + "label")].add(normalized_text(lab))
        for arc in link.findall(LB + "labelArc"):
            for name in locs.get(arc.get(XL + "from"), ()):
                out.setdefault(name, set()).update(res.get(arc.get(XL + "to"), ()))
    return {k: sorted(v) for k, v in out.items()}


def load_taxonomy(path, year):
    with zipfile.ZipFile(path) as z:
        root = xml(z, f"us-gaap-{year}.xsd")
        if root.get("targetNamespace") != f"http://fasb.org/us-gaap/{year}":
            raise ValueError("Unexpected taxonomy namespace")
        lab = labels(z, f"us-gaap-lab-{year}.xml", "http://www.xbrl.org/2003/role/label")
        doc = labels(z, f"us-gaap-doc-{year}.xml", "http://www.xbrl.org/2003/role/documentation")
        concepts = {}
        for e in root.findall(XS + "element"):
            name = e.get("name")
            if not name or name in concepts:
                raise ValueError("Missing or repeated concept")
            l = lab.get(name, [])
            dep = any(re.search(r"\bDeprecated\s+20\d\d\b", x, re.I) for x in l)
            concepts[name] = {
                "type": e.get("type"), "periodType": e.get(XI + "periodType"),
                "balance": e.get(XI + "balance"), "abstract": e.get("abstract", "false"),
                "substitutionGroup": e.get("substitutionGroup"), "deprecated": dep,
                "labelHash": digest(json.dumps(l, ensure_ascii=False)),
                "definitionHash": digest(json.dumps(doc.get(name, []), ensure_ascii=False))
            }
        dqc = sorted({m.group(1) for n in z.namelist()
                      if (m := re.search(r"/dqcrules/dqcrules-(\d{4})-\d{4}\.xsd$", n))})
        return concepts, dqc


def taxonomy_delta(old_path, new_path, old_year, new_year):
    old, dq0 = load_taxonomy(old_path, old_year)
    new, dq1 = load_taxonomy(new_path, new_year)
    common = old.keys() & new.keys()
    added, removed = sorted(new.keys() - old.keys()), sorted(old.keys() - new.keys())
    dep = sorted(k for k in common if new[k]["deprecated"] and not old[k]["deprecated"])
    changes = {k: [f for f in old[k] if old[k][f] != new[k][f]] for k in sorted(common)}
    changes = {k: v for k, v in changes.items() if v}
    def state(concepts, tag):
        if tag not in concepts:
            return "ABSENT"
        return "DEPRECATED" if concepts[tag]["deprecated"] else "PRESENT"
    focus = {metric: {tag: {"old": state(old, tag), "new": state(new, tag),
                            "changedFields": changes.get(tag, [])}
                      for tag in tags} for metric, tags in WATCH.items()}
    return {
        "mode": "AUDIT_ONLY", "years": [old_year, new_year],
        "counts": {"old": len(old), "new": len(new), "added": len(added),
                   "removed": len(removed), "newlyDeprecated": len(dep),
                   "changedAny": len(changes),
                   "changedDefinition": sum("definitionHash" in v for v in changes.values()),
                   "changedPeriodType": sum("periodType" in v for v in changes.values()),
                   "changedBalance": sum("balance" in v for v in changes.values())},
        "dqcRuleFiles": {"old": len(dq0), "new": len(dq1),
                         "added": sorted(set(dq1) - set(dq0)),
                         "removed": sorted(set(dq0) - set(dq1)),
                         "0181Present": "0181" in dq1},
        "watch": focus, "focusAdded": [k for k in added if FOCUS_PATTERN.search(k)],
        "focusRemoved": [k for k in removed if FOCUS_PATTERN.search(k)],
        "focusNewlyDeprecated": [k for k in dep if FOCUS_PATTERN.search(k)],
        "focusDefinitionChanges": [k for k, v in changes.items() if "definitionHash" in v and FOCUS_PATTERN.search(k)],
        "limits": "Core US-GAAP schema, standard labels and documentation only. Counts include abstract elements. "
                  "Hash changes include stylistic edits and are not proof of semantic changes. "
                  "No assessment of linkbase replacement equivalence, SRT, IFRS, or filer adoption."
    }


def tsv(z, name, required):
    with z.open(member(z, name + ".tsv")) as binary:
        with io.TextIOWrapper(binary, encoding="utf-8-sig", newline="") as stream:
            reader = csv.DictReader(stream, delimiter="\t", quoting=csv.QUOTE_MINIMAL)
            missing = set(required) - set(reader.fieldnames or [])
            if missing:
                raise ValueError(f"{name}: required columns absent: {sorted(missing)}")
            for row in reader:
                if None in row or any(v is None for v in row.values()):
                    raise ValueError(f"{name}: malformed TSV record")
                yield row


def classify(tag):
    if re.search(r"interest.*expense|interestanddebt|financecost|borrowingcost", tag, re.I):
        return "interestExpense"
    if re.search(r"depreciat|amorti[sz]|deplet", tag, re.I):
        return "depreciationAndAmortization"
    return None


def scope(row):
    # The SEC monthly file uses dimh=0x00000000 for non-dimensional data.
    # A missing dimension or a blank coreg does NOT establish consolidation.
    if row["coreg"].strip():
        return "COREGISTRANT_REVIEW"
    if row["dimn"] == "0" and row["dimh"] in {"0", "0x00000000", "00000000000000000000000000000000"}:
        return "UNSEGMENTED_UNVERIFIED"
    return "DIMENSIONED_REVIEW"


def notes_candidates(path, cik_map=PILOT):
    with zipfile.ZipFile(path) as z:
        subs = {r["adsh"]: r for r in tsv(z, "sub", ["adsh", "cik", "form", "filed", "period", "instance"])
                if r["cik"].lstrip("0") in cik_map and r["form"] in FORMS}
        if not subs:
            return {"archive": Path(path).name, "filings": [], "candidates": [],
                    "status": "NO_PILOT_FILINGS"}
        # Filter NUM first, so TAG and DIM dictionaries need only selected facts.
        rows = []
        for r in tsv(z, "num", ["adsh", "tag", "version", "ddate", "qtrs", "uom", "dimh",
                                  "dimn", "iprx", "coreg", "durp", "datp", "dcml", "value"]):
            if r["adsh"] not in subs or not classify(r["tag"]) or not re.fullmatch(r"[A-Z]{3}", r["uom"]):
                continue
            try:
                if not Decimal(r["value"]).is_finite():
                    continue
            except InvalidOperation:
                continue
            rows.append(r)
        tagkeys = {(r["tag"], r["version"]) for r in rows}
        tags = {(r["tag"], r["version"]): r for r in tsv(z, "tag", ["tag", "version", "custom", "iord", "datatype"])
                if (r["tag"], r["version"]) in tagkeys}
        dimkeys = {r["dimh"] for r in rows}
        # Actual 2026-10 archive header is dimhash, docs refer to dimh.
        dims = {}
        for r in tsv(z, "dim", ["segments", "segt"]):
            key = r.get("dimhash", r.get("dimh"))
            if key is None:
                raise ValueError("dim: missing dimhash/dimh")
            if key in dimkeys:
                dims[key] = r
        presentations = collections.defaultdict(set)
        for p in tsv(z, "pre", ["adsh", "tag", "version", "stmt", "report", "line"]):
            if p["adsh"] in subs and (p["tag"], p["version"]) in tagkeys:
                presentations[(p["adsh"], p["tag"], p["version"])].add(p["stmt"] or "NOTE_OR_OTHER")
        candidates = []
        for r in rows:
            s = subs[r["adsh"]]; tag = tags.get((r["tag"], r["version"]), {})
            dim = dims.get(r["dimh"], {})
            cik = s["cik"].lstrip("0")
            family = classify(r["tag"])
            candidates.append({
                "ticker": cik_map[cik], "cik": cik.zfill(10), "accession": r["adsh"],
                "filed": s["filed"], "form": s["form"], "filingPeriodRounded": s["period"],
                "tag": r["tag"], "taxonomyVersion": r["version"], "custom": tag.get("custom"),
                "periodType": tag.get("iord"), "dataType": tag.get("datatype"),
                "metricCandidate": family, "watchTagCandidate": r["tag"] in WATCH[family],
                "valueAsFiled": r["value"], "unit": r["uom"], "dateRounded": r["ddate"],
                "quarterCountRounded": r["qtrs"], "dateOffset": r["datp"], "durationOffset": r["durp"],
                "precision": r["dcml"], "priorityIndex": r["iprx"], "coregistrant": r["coreg"] or None,
                "dimensionHash": r["dimh"], "dimensionCount": r["dimn"], "dimensions": dim.get("segments"),
                "dimensionsTruncated": dim.get("segt"), "scope": scope(r),
                "presentation": sorted(presentations.get((r["adsh"], r["tag"], r["version"]), ())),
                "status": "REVIEW_ONLY",
                "filingDirectory": f"https://www.sec.gov/Archives/edgar/data/{cik}/{r['adsh'].replace('-', '')}/"
            })
        return {"archive": Path(path).name, "status": "AUDIT_ONLY",
                "filings": [{"ticker": cik_map[s["cik"].lstrip("0")], "cik": s["cik"].zfill(10),
                             "accession": s["adsh"], "filed": s["filed"], "form": s["form"]}
                            for s in subs.values()],
                "candidates": candidates,
                "limits": "Candidate classification uses name patterns; no semantic approval. Dates and durations "
                          "are rounded; offsets retained; verify exact periods and reporting scope in original filing. "
                          "Presentation joins are concept-level, not fact-level. No promotion to VERIFIED_SOURCE."}


def compare_companyfacts(candidate, documents):
    """Diagnostic presence only: date/duration rounded in Notes, no scope proof."""
    if candidate["custom"] == "1":
        return {"status": "CUSTOM_OUTSIDE_COMPANYFACTS"}
    if candidate["custom"] != "0":
        return {"status": "TAG_METADATA_MISSING"}
    cik = candidate["cik"]
    doc = documents.get(cik)
    if doc is None or str(doc.get("cik", "")).lstrip("0") != cik.lstrip("0"):
        return {"status": "COMPANYFACTS_NOT_AVAILABLE"}
    framework = candidate["taxonomyVersion"].split("/", 1)[0]
    concept = doc.get("facts", {}).get(framework, {}).get(candidate["tag"])
    if concept is None:
        return {"status": "TAG_NOT_EXPOSED"}
    try:
        rounded = date.fromisoformat(candidate["dateRounded"])
        qtrs = Decimal(candidate["quarterCountRounded"])
        value = Decimal(candidate["valueAsFiled"])
    except (ValueError, InvalidOperation):
        return {"status": "INVALID_NOTE_PERIOD"}
    matches = set()
    for obs in concept.get("units", {}).get(candidate["unit"], []):
        if obs.get("accn") != candidate["accession"]:
            continue
        try:
            end = date.fromisoformat(obs["end"])
            if abs((end-rounded).days) > 16 or Decimal(str(obs["val"])) != value:
                continue
            start = date.fromisoformat(obs["start"]) if obs.get("start") else None
            if (start is None) != (qtrs == 0):
                continue
            if start and abs(Decimal((end-start).days+1)/Decimal("91.3125") - qtrs) > Decimal("0.5"):
                continue
            matches.add((obs.get("start",""), obs["end"]))
        except (KeyError, ValueError, InvalidOperation):
            continue
    return {"status": "MATCHED_VALUE_APPROX_PERIOD" if len(matches) == 1 else
                      "MULTIPLE_POSSIBLE_PERIODS" if matches else "NO_MATCH_FOR_ACCESSION_VALUE",
            "matchedPeriods": [{"start": a or None,"end": b} for a,b in sorted(matches)]}


def attach_companyfacts_presence(report, directory):
    documents = {}
    for archive in report["archives"]:
        for item in archive["filings"]:
            cik = item["cik"]
            path = directory / (cik + ".json")
            if cik not in documents and path.is_file():
                with path.open(encoding="utf-8") as f:
                    documents[cik] = json.load(f)
        for candidate in archive["candidates"]:
            candidate["companyfactsPresence"] = compare_companyfacts(candidate, documents)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    d = sub.add_parser("taxonomy")
    d.add_argument("old", type=Path); d.add_argument("new", type=Path)
    d.add_argument("--old-year", type=int, default=2026); d.add_argument("--new-year", type=int, default=2027)
    n = sub.add_parser("notes")
    n.add_argument("archive", type=Path, nargs="+")
    n.add_argument("--companyfacts-dir", type=Path, help="Optional directory named by ten-digit CIK .json")
    for p in (d, n):
        p.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.command == "taxonomy":
        result = taxonomy_delta(args.old, args.new, args.old_year, args.new_year)
    else:
        result = {"mode": "REVIEW_ONLY", "archives": [notes_candidates(p) for p in args.archive]}
        if args.companyfacts_dir:
            attach_companyfacts_presence(result, args.companyfacts_dir)
    # Refuse to overwrite any existing output, including canonical data.
    with args.output.open("x", encoding="utf-8") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)
        f.write("\n")


if __name__ == "__main__":
    main()
