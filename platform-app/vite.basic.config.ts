import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins:[react()],
  build:{
    emptyOutDir:true,
    outDir:"../integrations/wordpress/optionscrafted-basic/assets",
    cssCodeSplit:false,
    lib:{entry:"src/basic/entry.tsx", name:"OptionsCraftedBasic", formats:["iife"], fileName:()=>"basic.js", cssFileName:"basic"},
    // The Basic product must not ship the React development runtime.
  },
  define:{"process.env.NODE_ENV":JSON.stringify("production")},
});
