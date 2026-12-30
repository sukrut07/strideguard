export const paperStyle = `
@page{size:A4;margin:0}
*{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
body{margin:0;background:#dae7e9;color:#142f3e;font:12pt/1.5 "Helvetica Neue",Arial,sans-serif}
button{display:block;position:sticky;top:10px;z-index:3;margin:14px auto;padding:14px 24px;border-radius:30px;background:#123341;color:white;border:none;cursor:pointer}
article{margin:16px auto;background:white;width:210mm;min-height:296mm;display:flex;flex-direction:column;overflow-wrap:anywhere}
.band{display:flex;justify-content:space-between;align-items:center;padding:0 16mm;height:38mm;position:relative;background:linear-gradient(110deg,#74e5c9,#a3d6fc 66%,#cebdfa);font-size:11pt;letter-spacing:.04em}
.band .hearts{position:absolute;inset:0;width:100%;height:100%;opacity:.3}
.band>:not(svg){position:relative;background:#ffffffcf;padding:6px 12px;border-radius:20px}
main{padding:13mm 16mm 6mm}small,dt,aside b{color:#00665c;text-transform:uppercase;letter-spacing:.09em;font-weight:bold;font-size:9pt}
h1{font-size:29pt;line-height:1.09;letter-spacing:-.04em;margin:4mm 0 5mm}
.lead{font-size:15pt;line-height:1.38;margin:0 0 8mm}
dl{margin:0 0 7mm;display:grid;grid-template-columns:1fr 1fr;gap:3mm}
dl div{border-radius:4mm;background:#def6ef;padding:4mm;min-height:24mm}
dl div:nth-child(2){background:#e1edff}dl div:nth-child(3){background:#fff0d8}dl div:nth-child(4){background:#eee7ff}
dt{color:#345060}dd{margin:1mm 0 0;font-size:12pt;font-weight:600}
p,dd{white-space:normal}
aside{border-left:4px solid #129889;padding:4mm 6mm;background:#f1f8f9;margin-top:7mm}aside b{display:block;margin-bottom:1mm}
footer{margin:auto 16mm 10mm;border-top:1px solid #abc5cc;padding-top:4mm;display:flex;justify-content:space-between;font-size:9pt;color:#385467;gap:5mm}
svg{width:100%;max-height:39mm}
.dense main{padding-top:9mm;font-size:11pt}
.dense .lead{font-size:12pt;line-height:1.35;margin-bottom:5mm}
.dense dd{font-size:10.5pt}
.dense dl div{padding:3mm}
.bars{display:grid;grid-template-columns:90px 1fr 50px;gap:9px;align-items:center;font-size:11pt}
.bars span{height:15px;background:#e6edf3;border-radius:8px}
.bars i{height:100%;display:block;border-radius:8px;background:#08887f}
.bars span:nth-of-type(2) i{background:#7660c1}
.cite{font-size:9pt;color:#405b6c}
a{color:#005f69}
@media screen and (max-width:800px){article{width:100%;min-height:0}.band{padding:10px;font-size:9pt}main{padding:20px}dl{grid-template-columns:1fr}footer{margin:20px}h1{font-size:24pt}}
@media print{button{display:none}article{margin:0;break-before:page}button+article{break-before:auto}body{background:white}}
`;
