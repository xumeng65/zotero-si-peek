function eq(a,b) { if (JSON.stringify(a)!==JSON.stringify(b)) throw new Error(JSON.stringify(a)+" != "+JSON.stringify(b)); }
const keys=(s,caption)=>siRefs(s,caption).map(x=>x.key);
eq(keys("Fig. S1"),["figure:S1"]);
eq(keys("Figure S12a"),["figure:S12"]);
eq(keys("Table S1 and Fig. S3"),["table:S1","figure:S3"]);
eq(keys("Figs. S1–S4"),["figure:S1","figure:S2","figure:S3","figure:S4"]);
eq(keys("Figure S1, S2 and S5"),["figure:S1","figure:S2","figure:S5"]);
eq(keys("Supplementary Figure 8."),["figure:S8"]);
eq(keys("Supporting Information Table 2"),["table:S2"]);
eq(keys("S8"),["figure:S8","table:S8"]);
eq(keys("Figure S12. SEM image of zinc"),["figure:S12"]);
eq(keys("Figure S12. SEM image shown in Figure S3",true),["figure:S12"]);
eq(keys("Results were shown in Figure S12",true),[]);
eq(siMatch({result:{kind:"figure",comment:"Figure S10. test"}},siRefs("Fig. S1")),false);
eq(siMatch({result:{kind:"figure",comment:"Fig. S1 | test"}},siRefs("Fig. S1")),true);
eq(siMatch({result:{kind:"figure",comment:"Figure 1. test"}},siRefs("Fig. S1")),false);
eq(siMatch({result:{kind:"table",comment:"Table S1. test"}},siRefs("Fig. S1")),false);
print("15 SI reference parsing/matching tests passed.");
