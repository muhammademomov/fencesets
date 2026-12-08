/* ===== CONFIG — edit prices and policies here ===== */
const CONFIG={
 proDiscount:0.20,   // contractor discount
 proMinSets:20,      // contractor price only from this many sets per order
 warrantyYears:'',   // e.g. '15' → "15-year warranty"
 returnDays:30,      // homeowner return window
 email:'info@UnitedSourceGroupllc.com',
 phone:'(502) 919-7005',
 formEndpoint:'',    // e.g. Formspree URL. Empty = opens email app
 /* part prices from USG Contractor Pricing 2026; set price = sum of parts */
 parts:{boardCx:11,boardEm:11,column:60,base:35,coverLine:2.83,closing:10,cap:2.48,hollow6:6.71,carve300:43,carve150:43,endPost:75} // endPost = end post kit (extra column at the end of a run)
};
const P=CONFIG.parts,KIT=P.column+P.base+P.coverLine+2*P.closing+P.cap;
const usd=n=>'$'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});

const LINES=[
 ['cx','Co-Extrusion','premium board with protective shell · 8 colors',
  [['Smoky Grey','#b7bbc3'],['Light Grey','#6b6f7a'],['Teak A','#8c5a3c'],['Rosewood','#5c4338'],['Oldwood','#bea187'],['Charcoal','#3c3b3b'],['Red Sanders','#68483c'],['Slivery Grey','#4f4b48']]],
 ['em','Regular Embossed','wood-grain board, best value · 6 colors',
  [['Red Sanders','#bf6f50'],['Teakwood','#c18853'],['Chocolate','#8f6952'],['Coffee','#aa775c'],['Grey','#948474'],['Black','#716864']]]];

/* [id, line, name, short, price, boards, extras] — set contents from Details-Catalogue-of-WPC-Fence.pdf */
const SETS=[
 ['cx-privacy','cx','Fully Enclosed','11 boards, no gaps',11*P.boardCx,11,[]],
 ['cx-semi','cx','Semi-Open','10 boards + 6 hollow connectors',10*P.boardCx+P.hollow6,10,['6 × Hollow connectors']],
 ['cx-deco150','cx','Decorative 150','9 boards + 150 mm aluminum panel',9*P.boardCx+P.carve150,9,['1 × Decorative aluminum carving panel (150 × 1800 mm)']],
 ['cx-deco300','cx','Decorative 300','9 boards + 300 mm aluminum panel',9*P.boardCx+P.carve300,9,['1 × Decorative aluminum carving panel (300 × 1800 mm)']],
 ['em-privacy','em','Fully Enclosed','11 boards, no gaps',11*P.boardEm,11,[]],
 ['em-semi','em','Semi-Open','10 boards + 6 hollow connectors',10*P.boardEm+P.hollow6,10,['6 × Hollow connectors']],
 ['em-deco300','em','Decorative 300','9 boards + 300 mm aluminum panel',9*P.boardEm+P.carve300,9,['1 × Decorative aluminum carving panel (300 × 1800 mm)']],
 ['em-hollow','em','Hollow Type','10 boards (150 × 25 mm) + 18 hollow connectors',10*P.boardEm+3*P.hollow6,10,['18 × Hollow connectors']]].map(s=>(s[4]+=KIT,s));
const SET=id=>SETS.find(s=>s[0]===id);
const lineName=k=>LINES.find(l=>l[0]===k)[1];
const BASE=['1 × Aluminum alloy column (70 × 70 mm)','1 × Aluminum cover line','2 × Aluminum closing lines','1 × Metal base','1 × Column cap','1 × Skirt edge cover','4 × Expansion bolts'];

/* Product pages — text from unitedsourcegroupllc.com product pages */
const PRODUCTS=[
{slug:'coex',title:'Co-Extrusion Fence Panels',img:'img/usg/coex.jpg',line:'cx',
 tagline:'Modern privacy fencing system combining durability, design, and easy installation.',
 overview:['This fencing system combines co-extrusion WPC panels with a durable aluminum structure, delivering long-term performance in outdoor environments.',
  'Designed for both functionality and aesthetics, the system offers two decorative panel options, allowing you to choose between a subtle or more prominent visual design depending on your project requirements.',
  'Built to resist moisture, UV exposure, and structural wear, it provides a reliable and modern alternative to traditional fencing materials.'],
 optTitle:'Design Options',
 options:[
  {t:'Option 1: Standard Decorative Panel (150mm)',d:'A clean and minimal design that integrates seamlessly into modern spaces.',b:['Subtle decorative accent','Balanced look between privacy and design','Ideal for residential and low-profile applications'],set:'cx-deco150'},
  {t:'Option 2: Premium Decorative Panel (300mm)',d:'A bolder and more visible design element for stronger architectural impact.',b:['Larger decorative surface for enhanced visibility','Creates a statement look','Ideal for villas, feature walls, and premium projects'],set:'cx-deco300'}],
 features:['Co-extrusion WPC panels for durability and weather resistance','Aluminum structural system for long-term stability','Two decorative design options (150mm & 300mm)','UV-resistant and moisture-proof surface','Modular system for easy installation','Low maintenance and long lifespan'],
 apps:['Residential fencing','Gardens and outdoor spaces','Villas and modern homes','Commercial and architectural projects'],
 included:['9 × Co-extrusion fence panels',...BASE,'1 × Decorative aluminum carving panel — Option A: 150mm × 1800mm, Option B: 300mm × 1800mm'],
 specs:[['Product Type','Co-Extrusion WPC Fence'],['Standard Size','1800mm (W) × 1800mm (H)'],['Panel Quantity','9 Panels per set'],['Panel Size','160mm (W) × 20mm (thickness)'],['Panel Material','Wood Plastic Composite (WPC)'],['Structure Material','Aluminum Alloy'],['Decorative Panel Options','150mm × 1800mm or 300mm × 1800mm'],['Color Options','8 colors (see below)'],['Installation','Modular DIY System'],['Application','Outdoor (Residential & Commercial)']]},
{slug:'privacy',title:'Fully Enclosed Privacy Fence Panels',img:'img/usg/privacy.jpg',line:'cx',
 tagline:'Maximum privacy fencing with clean, modern design and long-term durability.',
 overview:['This fencing system is built using co-extrusion WPC panels combined with a robust aluminum structural frame, designed specifically for projects that require full enclosure and privacy.',
  'Unlike decorative or semi-open designs, this configuration uses a fully enclosed panel structure, creating a solid and uniform barrier ideal for residential boundaries and secure outdoor spaces.',
  'The co-extrusion surface technology ensures enhanced resistance to moisture, UV exposure, and color fading, making it a reliable alternative to traditional wood or metal fencing.'],
 optTitle:'Design Configuration',
 options:[{t:'Fully Enclosed System (11 Panels)',d:'A continuous panel design with no gaps or decorative inserts, built for maximum coverage and a clean architectural look.',b:['Full privacy with no visibility through panels','Strong and uniform structure','Minimalist and modern appearance','Ideal for secure and enclosed spaces'],set:'cx-privacy'}],
 features:['Co-extrusion WPC panels for enhanced durability','Fully enclosed design for maximum privacy','Weather-resistant and UV-stable surface','High-strength aluminum structural system','Modular installation system','Low maintenance and long service life'],
 apps:['Residential boundary walls','Private villas and homes','Garden and backyard enclosures','Commercial perimeter fencing'],
 included:['11 × Co-extrusion fence panels',...BASE],
 specs:[['Product Type','Co-Extrusion WPC Privacy Fence'],['Standard Size','1800mm (W) × 1800mm (H)'],['Panel Quantity','11 Panels per set'],['Panel Size','160mm (W) × 20mm (thickness)'],['Panel Material','Wood Plastic Composite (WPC)'],['Surface Finish','Co-Extrusion Protective Layer'],['Structure Material','Aluminum Alloy'],['Design Type','Fully Enclosed (No Gaps)'],['Color Options','8 colors (see below)'],['Installation','Modular DIY System'],['Application','Outdoor (Residential & Commercial)']]},
{slug:'semi',title:'Hollow and Semi-Open Fence Panels',img:'img/usg/semi.jpg',line:'cx',
 tagline:'Modern semi-open fencing solution designed for airflow, style, and flexibility.',
 overview:['This fencing system combines co-extrusion WPC panels with a durable aluminum structure, enhanced by a hollow connector system that creates spacing between panels.',
  'Unlike fully enclosed fences, this design allows controlled airflow and partial visibility, making it ideal for outdoor spaces where openness and aesthetics are important.',
  'The co-extrusion surface ensures resistance to weather, moisture, and UV exposure, while the modular structure allows for easy installation and long-term reliability.'],
 optTitle:'Design Configuration',
 options:[{t:'Semi-Open System with Hollow Connectors (10 Panels)',d:'A modern fencing design that introduces spacing between panels for a lighter and more architectural look.',b:['Horizontal panel layout with spacing','Improved airflow and reduced wind resistance','Contemporary and minimal design','Balanced privacy and openness'],set:'cx-semi'}],
 features:['Co-extrusion WPC panels for durability and weather resistance','Hollow connector system for semi-open design','Aluminum structural components for strength','UV-resistant and moisture-proof surface','Modular system for quick installation','Low maintenance with long service life'],
 apps:['Garden fencing','Patios and outdoor seating areas','Modern residential spaces','Semi-private commercial environments'],
 included:['10 × Co-extrusion fence panels',...BASE,'6 × Hollow connectors'],
 specs:[['Product Type','Co-Extrusion WPC Fence'],['Standard Size','1800mm (W) × 1800mm (H)'],['Panel Quantity','10 Panels per set'],['Panel Size','160mm (W) × 20mm (thickness)'],['Panel Material','Wood Plastic Composite (WPC)'],['Surface Finish','Co-Extrusion Protective Layer'],['Structure Material','Aluminum Alloy'],['Design Type','Semi-Open (Hollow Connector System)'],['Connector Type','Hollow Connectors (6 pcs)'],['Color Options','8 colors (see below)'],['Installation','Modular DIY System'],['Application','Outdoor (Residential & Commercial)']]},
{slug:'embossed',title:'Regular Embossed Fence Panels',img:'img/usg/embossed.jpg',line:'em',
 tagline:'Modern, durable fencing solution with natural wood texture and long-term outdoor performance.',
 overview:['This fencing system features regular embossed WPC panels combined with a strong aluminum structural frame, offering a reliable and cost-effective solution for outdoor spaces.',
  'Designed to replicate the appearance of natural wood, the embossed surface provides a clean and consistent texture while eliminating the common problems of traditional timber such as rotting, cracking, and high maintenance.',
  'Built for durability, this system is resistant to moisture, UV exposure, and weather conditions, making it suitable for both residential and commercial applications.'],
 optTitle:'Design Options',
 options:[
  {t:'Option 1: 9 Panel Configuration (With Decorative Panel)',d:'A balanced design that integrates a decorative aluminum carving panel for added visual appeal.',b:['Includes decorative aluminum panel (300mm × 1800mm)','Clean and modern appearance','Ideal for residential and garden applications'],set:'em-deco300'},
  {t:'Option 2: 10 Panel Configuration (Semi-Open Structure)',d:'A slightly more flexible structure using hollow connectors for a modern and lightweight design.',b:['Includes hollow connectors for panel spacing','Improved airflow and contemporary look','Suitable for patios and semi-private spaces'],set:'em-semi'},
  {t:'Option 3: 11 Panel Configuration (Fully Enclosed Design)',d:'A fully enclosed fence system designed for maximum privacy and uniform appearance.',b:['No decorative or open sections','Strong, continuous panel structure','Ideal for boundary walls and high-privacy areas'],set:'em-privacy'},
  {t:'Option 4: Hollow Type (10 Panels, 150 × 25 mm)',d:'Thicker 150 × 25 mm embossed panels with 18 hollow connectors for wider spacing.',b:['Wider gaps and a lighter look','Maximum airflow','Thicker, stronger panels'],set:'em-hollow'}],
 features:['Embossed WPC panels with natural wood-like texture','Durable aluminum structural components','Weather-resistant and UV-stable materials','Multiple configuration options (9, 10, or 11 panels)','Modular system for easy installation','Low maintenance with long service life'],
 apps:['Residential fencing','Garden and backyard enclosures','Boundary walls','Commercial outdoor spaces'],
 included:['9 / 10 / 11 × Embossed WPC fence panels (depending on configuration)',...BASE,'Decorative aluminum panel (selected models)','Hollow connectors (semi-open and hollow configurations)'],
 specs:[['Product Type','Regular Embossed WPC Fence'],['Standard Size','1800mm (W) × 1800mm (H)'],['Panel Options','9 / 10 / 11 Panels per set'],['Panel Size','160mm × 20mm (Hollow Type: 150mm × 25mm)'],['Panel Material','Wood Plastic Composite (WPC)'],['Surface Finish','Embossed Wood Texture'],['Structure Material','Aluminum Alloy'],['Optional Features','Decorative Aluminum Panel / Hollow Connectors'],['Color Options','6 colors (see below)'],['Installation','Modular DIY System'],['Application','Outdoor (Residential & Commercial)']]},
{slug:'carving',title:'Decorative Aluminum Carving Panels',img:'img/usg/carving.jpg',line:null,
 tagline:'Architectural design panels that elevate fencing with style and customization.',
 overview:['These decorative panels are made from high-quality aluminum alloy, designed to be integrated into fencing systems or used as standalone architectural features.',
  'With customizable patterns and sizes, they add a distinct visual identity to outdoor spaces while maintaining durability and weather resistance.',
  'Unlike standard fence panels, these are purely design-driven elements, allowing you to transform a simple fence into a premium architectural feature.'],
 optTitle:'Design Options',
 options:[
  {t:'Custom Pattern Designs',d:'Panels can be manufactured in a wide range of laser-cut patterns to match different architectural styles.',b:['Geometric and modern patterns','Classic and ornamental designs','Fully customizable layouts'],img:'img/carving-patterns.jpg'},
  {t:'Flexible Integration',d:'Can be used in multiple ways depending on the project:',b:['Integrated into WPC fencing systems','Used as feature panels within walls','Applied as decorative screens or partitions'],img:'img/carving-close.jpg'}],
 panelPrice:P.carve300,
 features:['High-quality aluminum alloy construction','Precision laser-cut designs','Fully customizable patterns and sizes','Weather-resistant and corrosion-proof','Lightweight yet durable','Easy integration with fence systems'],
 apps:['Fence decoration and enhancement','Garden feature panels','Outdoor partitions and screens','Architectural facade elements','Residential and commercial projects'],
 included:['1 × Aluminum carving panel','Optional integration components (depending on application)','Standard reference size: 300mm × 1800mm (custom sizes available)'],
 specs:[['Product Type','Decorative Aluminum Carving Panel'],['Material','Aluminum Alloy'],['Standard Size','300mm × 1800mm (also 150mm × 1800mm)'],['Thickness','Customizable'],['Design Type','Laser-Cut Patterns'],['Pattern Options','Customizable'],['Color Options','Customizable'],['Finish','Powder-Coated / Weather Resistant'],['Application','Fence Integration / Decorative Panels / Screens']]}];
const PROD=slug=>PRODUCTS.find(p=>p.slug===slug);
const prodSets=p=>p.options.filter(o=>o.set).map(o=>SET(o.set));
const fromPrice=p=>p.panelPrice||Math.min(...prodSets(p).map(s=>s[4]));

/* ===== SHOP (Phase 1) ===== */
const SECTION_FT=1800/304.8;            // actual section width: 1.8 m = 5.906 ft
/* End-post rule — NEEDS OWNER CONFIRMATION (spec §9.5).
   Physics: every kit has 1 column, a straight run of N sections needs N+1 columns,
   so 1 extra end post per separate run. */
CONFIG.endPostPerRun=1;
CONFIG.endPostRuleConfirmed=false;
const STYLES=[
 ['privacy','Privacy Fence','Fully enclosed, no gaps. Maximum privacy.',['cx-privacy','em-privacy']],
 ['semi-open','Semi-Open Fence','Spacing between boards for airflow and light.',['cx-semi','em-semi','em-hollow']],
 ['decorative','Decorative Fence','Boards plus a laser-cut aluminum panel.',['cx-deco150','cx-deco300','em-deco300']]];
const styleOf=id=>STYLES.find(s=>s[3].includes(id));
/* which product page text describes each set */
const SET_PRODUCT={'cx-privacy':'privacy','cx-semi':'semi','cx-deco150':'coex','cx-deco300':'coex','em-privacy':'embossed','em-semi':'embossed','em-deco300':'embossed','em-hollow':'embossed'};
/* clearest photo for cards (set photo kept in gallery) */
const SET_HERO={'cx-privacy':'img/usg/privacy.jpg','cx-semi':'img/usg/semi.jpg','cx-deco150':'img/usg/coex.jpg','cx-deco300':'img/usg/coex.jpg','em-privacy':'img/usg/embossed.jpg'};
const ACCESSORIES=[
 ['end-post','End Post Kit','Extra column, base and cap to finish the end of a fence run.',P.endPost,'img/part-column.jpg'],
 ['carving-150','Aluminum Carving Panel 150','Decorative panel, 150 × 1800 mm.',P.carve150,'img/carving-patterns.jpg'],
 ['carving-300','Aluminum Carving Panel 300','Decorative panel, 300 × 1800 mm.',P.carve300,'img/carving-close.jpg']];
/* unified item lookup for cart */
const ITEM=id=>{const s=SET(id);
 if(s){const st=styleOf(id);return {id,kind:'kit',name:`${lineName(s[1])} ${s[2]}`,short:s[3],price:s[4],img:SET_HERO[id]||`img/${id}.jpg`,material:lineName(s[1]),line:s[1],style:st[1],colors:LINES.find(l=>l[0]===s[1])[3]}}
 const a=ACCESSORIES.find(x=>x[0]===id);
 return a?{id,kind:'accessory',name:a[1],short:a[2],price:a[3],img:a[4],colors:null}:null};
