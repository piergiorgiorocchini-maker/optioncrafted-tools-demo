import csv
import io
import tempfile
import unittest
import zipfile
from pathlib import Path
from sec_xbrl_research import notes_candidates, scope, taxonomy_delta, compare_companyfacts


def tsv(fields, rows):
    stream = io.StringIO(newline="")
    writer = csv.DictWriter(stream, fieldnames=fields, delimiter="\t", lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return stream.getvalue()


def taxonomy_fixture(path, year, entries):
    ns = 'http://www.w3.org/2001/XMLSchema'
    link = 'http://www.xbrl.org/2003/linkbase'
    xl = 'http://www.w3.org/1999/xlink'
    xbrli = 'http://www.xbrl.org/2003/instance'
    prefix = f'us-gaap-{year}/elts/'
    schema = f'<xs:schema xmlns:xs="{ns}" xmlns:xbrli="{xbrli}" targetNamespace="http://fasb.org/us-gaap/{year}">'
    schema += ''.join(f'<xs:element name="{n}" type="xs:decimal" xbrli:periodType="{p}"/>' for n,p,*_ in entries) + '</xs:schema>'
    def label_file(role, idx):
        parts = [f'<link:linkbase xmlns:link="{link}" xmlns:xlink="{xl}"><link:labelLink>']
        for n,p,l,d in entries:
            parts.extend([f'<link:loc xlink:href="us-gaap-{year}.xsd#us-gaap_{n}" xlink:label="loc_{n}"/>',
                          f'<link:label xlink:role="{role}" xlink:label="lab_{n}">{(l,d)[idx]}</link:label>',
                          f'<link:labelArc xlink:from="loc_{n}" xlink:to="lab_{n}"/>'])
        return ''.join(parts) + '</link:labelLink></link:linkbase>'
    with zipfile.ZipFile(path, 'w') as z:
        z.writestr(prefix+f'us-gaap-{year}.xsd', schema)
        z.writestr(prefix+f'us-gaap-lab-{year}.xml', label_file('http://www.xbrl.org/2003/role/label',0))
        z.writestr(prefix+f'us-gaap-doc-{year}.xml', label_file('http://www.xbrl.org/2003/role/documentation',1))


class TaxonomyTests(unittest.TestCase):
    def test_exact_delta(self):
        with tempfile.TemporaryDirectory() as tmp:
            a,b=Path(tmp)/'a.zip',Path(tmp)/'b.zip'
            taxonomy_fixture(a,2026,[('InterestExpense','duration','Interest','Old definition'),
                ('Depreciation','duration','Depreciation','Same'),('Old','instant','Old','Same')])
            taxonomy_fixture(b,2027,[('InterestExpense','duration','Interest','New definition'),
                ('Depreciation','duration','Depreciation (Deprecated 2027)','Same'),('New','instant','New','Same')])
            result=taxonomy_delta(a,b,2026,2027)
            self.assertEqual(result['counts']['added'],1)
            self.assertEqual(result['counts']['removed'],1)
            self.assertEqual(result['counts']['newlyDeprecated'],1)
            self.assertIn('definitionHash',result['watch']['interestExpense']['InterestExpense']['changedFields'])
            self.assertEqual(result['watch']['depreciationAndAmortization']['Depreciation']['new'],'DEPRECATED')
            self.assertEqual(result['watch']['interestExpense']['InterestExpenseOperating']['new'],'ABSENT')


class NotesTests(unittest.TestCase):
    def test_scope_and_zero_preserved(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'test.zip'
            adsh='0000320193-26-000001'
            common={'adsh':adsh,'tag':'InterestExpense','version':'us-gaap/2026','ddate':'20260930',
                    'qtrs':'4','uom':'USD','dimh':'0x00000000','dimn':'0','iprx':'0','coreg':'',
                    'durp':'0','datp':'-0.1','dcml':'-3','value':'0'}
            rows=[common,dict(common,tag='InterestExpenseOperating',value='3',dimh='hash',dimn='1'),
                  dict(common,tag='InterestExpenseNonoperating',value='5',coreg='SUB'),
                  dict(common,tag='InterestExpense',value='1',uom='shares'),
                  dict(common,tag='Depreciation',value='NaN')]
            with zipfile.ZipFile(p,'w') as z:
                z.writestr('sub.tsv',tsv(['adsh','cik','form','filed','period','instance'],[
                    {'adsh':adsh,'cik':'320193','form':'10-K','filed':'20261031','period':'20260930','instance':'test.xml'}]))
                z.writestr('num.tsv',tsv(list(common),rows))
                z.writestr('tag.tsv',tsv(['tag','version','custom','iord','datatype'],[
                    {'tag':x,'version':'us-gaap/2026','custom':'0','iord':'D','datatype':'monetary'}
                    for x in ('InterestExpense','InterestExpenseOperating','InterestExpenseNonoperating')]))
                z.writestr('dim.tsv',tsv(['dimhash','segments','segt'],[{'dimhash':'hash','segments':'Axis=A\tB;','segt':'0'}]))
                z.writestr('pre.tsv',tsv(['adsh','tag','version','stmt','report','line'],[
                    {'adsh':adsh,'tag':'InterestExpense','version':'us-gaap/2026','stmt':'IS','report':'1','line':'1'}]))
            report=notes_candidates(p)
            items=report['candidates']
            self.assertEqual(len(items),3)
            self.assertEqual(items[0]['valueAsFiled'],'0')
            self.assertEqual(items[0]['scope'],'UNSEGMENTED_UNVERIFIED')
            self.assertEqual(items[0]['dateOffset'],'-0.1')
            self.assertEqual(items[1]['scope'],'DIMENSIONED_REVIEW')
            self.assertEqual(items[1]['dimensions'],'Axis=A\tB;')
            self.assertEqual(items[2]['scope'],'COREGISTRANT_REVIEW')
            self.assertTrue(all(x['status']=='REVIEW_ONLY' for x in items))

    def test_unknown_scope_not_promoted(self):
        self.assertEqual(scope({'coreg':'','dimn':'0','dimh':''}),'DIMENSIONED_REVIEW')

    def test_companyfacts_presence_diagnostic_only(self):
        candidate = {"custom":"0","cik":"0000320193","taxonomyVersion":"us-gaap/2026",
                     "tag":"InterestExpense","unit":"USD","accession":"0000320193-26-000001",
                     "dateRounded":"20260930","quarterCountRounded":"4","valueAsFiled":"1.0"}
        obs={"accn":candidate["accession"],"start":"2025-09-28","end":"2026-09-26","val":1}
        doc={"cik":320193,"facts":{"us-gaap":{"InterestExpense":{"units":{"USD":[obs]}}}}}
        docs={candidate["cik"]:doc}
        self.assertEqual(compare_companyfacts(candidate,docs)["status"],"MATCHED_VALUE_APPROX_PERIOD")
        self.assertEqual(compare_companyfacts(dict(candidate,valueAsFiled="2"),docs)["status"],"NO_MATCH_FOR_ACCESSION_VALUE")
        self.assertEqual(compare_companyfacts(dict(candidate,custom="1"),docs)["status"],"CUSTOM_OUTSIDE_COMPANYFACTS")
        self.assertEqual(compare_companyfacts(candidate,{})["status"],"COMPANYFACTS_NOT_AVAILABLE")
        doc["facts"]["us-gaap"]["InterestExpense"]["units"]["USD"].append(dict(obs,end="2026-09-27"))
        self.assertEqual(compare_companyfacts(candidate,docs)["status"],"MULTIPLE_POSSIBLE_PERIODS")

    def test_no_filings(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'test.zip'
            with zipfile.ZipFile(p,'w') as z:
                z.writestr('sub.tsv',tsv(['adsh','cik','form','filed','period','instance'],[]))
            self.assertEqual(notes_candidates(p)['status'],'NO_PILOT_FILINGS')


if __name__ == '__main__':
    unittest.main()
