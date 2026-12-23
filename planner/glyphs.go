package planner

const glyphNames = `AE=C6 AEacute=1FC AEmacron=1E2 Aacute=C1 Abreve=102 Acaron=1CD Acircumflex=C2 Acyrillic=410 Adblgrave=200 Adieresis=C4 Adieresismacron=1DE Adotmacron=1E0 Agrave=C0
Ainvertedbreve=202 Alpha=391 Amacron=100 Aogonek=104 Aring=C5 Aringacute=1FA Atilde=C3 Becyrillic=411 Beta=392 Bhook=181 Btopbar=182 Cacute=106 Ccaron=10C Ccedilla=C7
Ccircumflex=108 Cdot=10A Cdotaccent=10A Checyrillic=427 Chi=3A7 Chook=187 DZ=1F1 DZcaron=1C4 Dafrican=189 Dcaron=10E Dcroat=110 Decyrillic=414 Delta=2206 Deltagreek=394
Dhook=18A Djecyrillic=402 Dslash=110 Dtopbar=18B Dz=1F2 Dzcaron=1C5 Dzecyrillic=405 Dzhecyrillic=40F Eacute=C9 Ebreve=114 Ecaron=11A Ecircumflex=CA Ecyrillic=404
Edblgrave=204 Edieresis=CB Edot=116 Edotaccent=116 Efcyrillic=424 Egrave=C8 Eightroman=2167 Einvertedbreve=206 Elcyrillic=41B Elevenroman=216A Emacron=112 Emcyrillic=41C
Encyrillic=41D Eng=14A Eogonek=118 Eopen=190 Epsilon=395 Ercyrillic=420 Ereversed=18E Ereversedcyrillic=42D Escyrillic=421 Esh=1A9 Eta=397 Eth=D0 Euro=20AC Ezh=1B7
Ezhcaron=1EE Ezhreversed=1B8 Fhook=191 Fiveroman=2164 Fourroman=2163 Gacute=1F4 Gamma=393 Gammaafrican=194 Gbreve=11E Gcaron=1E6 Gcedilla=122 Gcircumflex=11C
Gcommaaccent=122 Gdot=120 Gdotaccent=120 Gecyrillic=413 Ghook=193 Gjecyrillic=403 Gstroke=1E4 H18533=25CF Hardsigncyrillic=42A Hbar=126 Hcircumflex=124 IAcyrillic=42F
IJ=132 IUcyrillic=42E Iacute=CD Ibreve=12C Icaron=1CF Icircumflex=CE Icyrillic=406 Idblgrave=208 Idieresis=CF Idot=130 Idotaccent=130 Iecyrillic=415 Ifraktur=2111
Igrave=CC Iicyrillic=418 Iinvertedbreve=20A Iishortcyrillic=419 Imacron=12A Iocyrillic=401 Iogonek=12E Iota=399 Iotaafrican=196 Iotadieresis=3AA Istroke=197 Itilde=128
Jcircumflex=134 Jecyrillic=408 Kacyrillic=41A Kappa=39A Kcaron=1E8 Kcedilla=136 Kcommaaccent=136 Khacyrillic=425 Khook=198 Kjecyrillic=40C LJ=1C7 Lacute=139 Lambda=39B
Lcaron=13D Lcedilla=13B Lcommaaccent=13B Ldot=13F Ldotaccent=13F Lj=1C8 Ljecyrillic=409 Lslash=141 Mturned=19C Mu=39C NJ=1CA Nacute=143 Ncaron=147 Ncedilla=145
Ncommaaccent=145 Nhookleft=19D Nineroman=2168 Nj=1CB Njecyrillic=40A Ntilde=D1 Nu=39D OE=152 Oacute=D3 Obreve=14E Ocaron=1D1 Ocenteredtilde=19F Ocircumflex=D4
Ocyrillic=41E Odblacute=150 Odblgrave=20C Odieresis=D6 Ograve=D2 Ohm=2126 Ohorn=1A0 Ohungarumlaut=150 Oi=1A2 Oinvertedbreve=20E Omacron=14C Omega=2126 Omegagreek=3A9
Omicron=39F Oneroman=2160 Oogonek=1EA Oogonekmacron=1EC Oopen=186 Oslash=D8 Oslashacute=1FE Ostrokeacute=1FE Otilde=D5 Pecyrillic=41F Phi=3A6 Phook=1A4 Pi=3A0 Psi=3A8
Racute=154 Rcaron=158 Rcedilla=156 Rcommaaccent=156 Rdblgrave=210 Rfraktur=211C Rho=3A1 Rinvertedbreve=212 Sacute=15A Scaron=160 Scedilla=15E Schwa=18F Scircumflex=15C
Scommaaccent=218 Sevenroman=2166 Shacyrillic=428 Shchacyrillic=429 Sigma=3A3 Sixroman=2165 Softsigncyrillic=42C Tau=3A4 Tbar=166 Tcaron=164 Tcedilla=162 Tcommaaccent=162
Tecyrillic=422 Tenroman=2169 Theta=398 Thook=1AC Thorn=DE Threeroman=2162 Tonefive=1BC Tonesix=184 Tonetwo=1A7 Tretroflexhook=1AE Tsecyrillic=426 Tshecyrillic=40B
Twelveroman=216B Tworoman=2161 Uacute=DA Ubreve=16C Ucaron=1D3 Ucircumflex=DB Ucyrillic=423 Udblacute=170 Udblgrave=214 Udieresis=DC Udieresisacute=1D7 Udieresiscaron=1D9
Udieresisgrave=1DB Udieresismacron=1D5 Ugrave=D9 Uhorn=1AF Uhungarumlaut=170 Uinvertedbreve=216 Umacron=16A Uogonek=172 Upsilon=3A5 Upsilon1=3D2
Upsilonacutehooksymbolgreek=3D3 Upsilonafrican=1B1 Upsilondieresis=3AB Upsilondieresishooksymbolgreek=3D4 Upsilonhooksymbol=3D2 Uring=16E Ushortcyrillic=40E Utilde=168
Vecyrillic=412 Vhook=1B2 Wcircumflex=174 Xi=39E Yacute=DD Ycircumflex=176 Ydieresis=178 Yericyrillic=42B Yhook=1B3 Yicyrillic=407 Zacute=179 Zcaron=17D Zdot=17B
Zdotaccent=17B Zecyrillic=417 Zeta=396 Zhecyrillic=416 Zstroke=1B5 aacute=E1 abreve=103 acaron=1CE acircumflex=E2 acute=B4 acyrillic=430 adblgrave=201 adieresis=E4
adieresismacron=1DF adotmacron=1E1 ae=E6 aeacute=1FD aemacron=1E3 afii00208=2015 afii08941=20A4 afii10017=410 afii10018=411 afii10019=412 afii10020=413 afii10021=414
afii10022=415 afii10023=401 afii10024=416 afii10025=417 afii10026=418 afii10027=419 afii10028=41A afii10029=41B afii10030=41C afii10031=41D afii10032=41E afii10033=41F
afii10034=420 afii10035=421 afii10036=422 afii10037=423 afii10038=424 afii10039=425 afii10040=426 afii10041=427 afii10042=428 afii10043=429 afii10044=42A afii10045=42B
afii10046=42C afii10047=42D afii10048=42E afii10049=42F afii10051=402 afii10052=403 afii10053=404 afii10054=405 afii10055=406 afii10056=407 afii10057=408 afii10058=409
afii10059=40A afii10060=40B afii10061=40C afii10062=40E afii10065=430 afii10066=431 afii10067=432 afii10068=433 afii10069=434 afii10070=435 afii10071=451 afii10072=436
afii10073=437 afii10074=438 afii10075=439 afii10076=43A afii10077=43B afii10078=43C afii10079=43D afii10080=43E afii10081=43F afii10082=440 afii10083=441 afii10084=442
afii10085=443 afii10086=444 afii10087=445 afii10088=446 afii10089=447 afii10090=448 afii10091=449 afii10092=44A afii10093=44B afii10094=44C afii10095=44D afii10096=44E
afii10097=44F afii10099=452 afii10100=453 afii10101=454 afii10102=455 afii10103=456 afii10104=457 afii10105=458 afii10106=459 afii10107=45A afii10108=45B afii10109=45C
afii10110=45E afii10145=40F afii10193=45F afii57636=20AA afii61248=2105 afii61289=2113 afii61352=2116 afii61573=202C afii61574=202D afii61575=202E agrave=E0
ainvertedbreve=203 aleph=2135 allequal=224C alpha=3B1 alphatonos=3AC amacron=101 ampersand=26 angle=2220 angstrom=212B aogonek=105 approaches=2250 approxequal=2248
approxequalorimage=2252 approximatelyequal=2245 aring=E5 aringacute=1FB arrowboth=2194 arrowdashdown=21E3 arrowdashleft=21E0 arrowdashright=21E2 arrowdashup=21E1
arrowdblboth=21D4 arrowdbldown=21D3 arrowdblleft=21D0 arrowdblright=21D2 arrowdblup=21D1 arrowdown=2193 arrowdownleft=2199 arrowdownright=2198 arrowdownwhite=21E9
arrowleft=2190 arrowleftdbl=21D0 arrowleftdblstroke=21CD arrowleftoverright=21C6 arrowleftwhite=21E6 arrowright=2192 arrowrightdblstroke=21CF arrowrightoverleft=21C4
arrowrightwhite=21E8 arrowtableft=21E4 arrowtabright=21E5 arrowup=2191 arrowupdn=2195 arrowupdnbse=21A8 arrowupdownbase=21A8 arrowupleft=2196 arrowupleftofdown=21C5
arrowupright=2197 arrowupwhite=21E7 asciicircum=5E asciitilde=7E asterisk=2A asteriskmath=2217 asterism=2042 asymptoticallyequal=2243 at=40 atilde=E3 backslash=5C bar=7C
because=2235 becyrillic=431 beta=3B2 betasymbolgreek=3D0 blackcircle=25CF blacksquare=25A0 braceleft=7B braceright=7D bracketleft=5B bracketright=5D brokenbar=A6
bstroke=180 btopbar=183 bullet=2022 bulletoperator=2219 cacute=107 capslock=21EA careof=2105 carriagereturn=21B5 ccaron=10D ccedilla=E7 ccircumflex=109 cdot=10B
cdotaccent=10B cedilla=B8 cent=A2 centigrade=2103 checkmark=2713 checyrillic=447 chi=3C7 chook=188 circle=25CB circlemultiply=2297 circleot=2299 circleplus=2295
clickalveolar=1C2 clickdental=1C0 clicklateral=1C1 clickretroflex=1C3 colon=3A colonmonetary=20A1 colonsign=20A1 comma=2C congruent=2245 contourintegral=222E controlDEL=7F
copyright=A9 cruzeiro=20A2 curlyand=22CF curlyor=22CE currency=A4 dagger=2020 daggerdbl=2021 dblarrowleft=21D4 dblarrowright=21D2 dblintegral=222C dbllowline=2017
dblverticalbar=2016 dcaron=10F dcroat=111 decyrillic=434 degree=B0 delta=3B4 deltaturned=18D dieresis=A8 divide=F7 divides=2223 divisionslash=2215 djecyrillic=452
dmacron=111 dollar=24 dong=20AB dotlessi=131 dotmath=22C5 dtopbar=18C dz=1F3 dzcaron=1C6 dzecyrillic=455 dzhecyrillic=45F eacute=E9 ebreve=115 ecaron=11B ecircumflex=EA
ecyrillic=454 edblgrave=205 edieresis=EB edot=117 edotaccent=117 efcyrillic=444 egrave=E8 eight=38 eightroman=2177 einvertedbreve=207 elcyrillic=43B element=2208
elevenroman=217A ellipsis=2026 ellipsisvertical=22EE emacron=113 emcyrillic=43C emdash=2014 emptyset=2205 encyrillic=43D endash=2013 eng=14B eogonek=119 epsilon=3B5
epsilontonos=3AD equal=3D equivalence=2261 ercyrillic=440 ereversedcyrillic=44D escyrillic=441 eshreversedloop=1AA estimated=212E eta=3B7 etatonos=3AE eth=F0 eturned=1DD
euro=20AC exclam=21 exclamdbl=203C exclamdown=A1 existential=2203 ezhcaron=1EF ezhreversed=1B9 ezhtail=1BA fahrenheit=2109 ff=FB00 ffi=FB03 ffl=FB04 fi=FB01
figuredash=2012 filledbox=25A0 five=35 fiveeighths=215D fiveroman=2174 fl=FB02 florin=192 forall=2200 four=34 fourroman=2173 fraction=2044 franc=20A3 gacute=1F5 gamma=3B3
gbreve=11F gcaron=1E7 gcedilla=123 gcircumflex=11D gcommaaccent=123 gdot=121 gdotaccent=121 gecyrillic=433 geometricallyequal=2251 germandbls=DF gjecyrillic=453
glottalinvertedstroke=1BE gradient=2207 grave=60 greater=3E greaterequal=2265 greaterequalorless=22DB greaterorequivalent=2273 greaterorless=2277 greateroverequal=2267
gstroke=1E5 guillemotleft=AB guillemotright=BB guilsinglleft=2039 guilsinglright=203A hardsigncyrillic=44A harpoonleftbarbup=21BC harpoonrightbarbup=21C0 hbar=127
hcircumflex=125 horizontalbar=2015 hv=195 hyphen=2D hyphentwo=2010 iacute=ED iacyrillic=44F ibreve=12D icaron=1D0 icircumflex=EE icyrillic=456 idblgrave=209 idieresis=EF
iecyrillic=435 igrave=EC iicyrillic=438 iinvertedbreve=20B iishortcyrillic=439 ij=133 imacron=12B imageorapproximatelyequal=2253 increment=2206 infinity=221E integral=222B
intersection=2229 iocyrillic=451 iogonek=12F iota=3B9 iotadieresis=3CA iotatonos=3AF itilde=129 iucyrillic=44E jcaron=1F0 jcircumflex=135 jecyrillic=458 kacyrillic=43A
kappa=3BA kcaron=1E9 kcedilla=137 kcommaaccent=137 kgreenlandic=138 khacyrillic=445 khook=199 kjecyrillic=45C lacute=13A lambda=3BB lambdastroke=19B lbar=19A lcaron=13E
lcedilla=13C lcommaaccent=13C ldot=140 ldotaccent=140 less=3C lessequal=2264 lessequalorgreater=22DA lessorequivalent=2272 lessorgreater=2276 lessoverequal=2266 lira=20A4
lj=1C9 ljecyrillic=459 logicaland=2227 logicalnot=AC logicalor=2228 longs=17F lslash=142 lsquare=2113 macron=AF middot=B7 minus=2212 minuscircle=2296 minusplus=2213
minute=2032 mu=B5 mu1=B5 muchgreater=226B muchless=226A mugreek=3BC multiply=D7 nabla=2207 nacute=144 napostrophe=149 nbspace=A0 ncaron=148 ncedilla=146 ncommaaccent=146
newsheqelsign=20AA nine=39 nineroman=2178 nj=1CC njecyrillic=45A nlegrightlong=19E nonbreakingspace=A0 notcontains=220C notelement=2209 notelementof=2209 notequal=2260
notgreater=226F notgreaternorequal=2271 notgreaternorless=2279 notidentical=2262 notless=226E notlessnorequal=2270 notparallel=2226 notprecedes=2280 notsubset=2284
notsucceeds=2281 notsuperset=2285 ntilde=F1 nu=3BD numbersign=23 numero=2116 oacute=F3 obreve=14F ocaron=1D2 ocircumflex=F4 ocyrillic=43E odblacute=151 odblgrave=20D
odieresis=F6 oe=153 ograve=F2 ohorn=1A1 ohungarumlaut=151 oi=1A3 oinvertedbreve=20F omacron=14D omega=3C9 omega1=3D6 omegatonos=3CE omicron=3BF omicrontonos=3CC one=31
onedotenleader=2024 oneeighth=215B onehalf=BD onequarter=BC oneroman=2170 onethird=2153 oogonek=1EB oogonekmacron=1ED ordfeminine=AA ordmasculine=BA orthogonal=221F
oslash=F8 oslashacute=1FF ostrokeacute=1FF otilde=F5 overline=203E overscore=AF pagedown=21DF pageup=21DE paragraph=B6 parallel=2225 parenleft=28 parenright=29
partialdiff=2202 pecyrillic=43F percent=25 period=2E periodcentered=B7 perpendicular=22A5 perthousand=2030 peseta=20A7 phi=3C6 phi1=3D5 phisymbolgreek=3D5 phook=1A5 pi=3C0
pisymbolgreek=3D6 plus=2B pluscircle=2295 plusminus=B1 precedes=227A prescription=211E primereversed=2035 product=220F propersubset=2282 propersuperset=2283
proportion=2237 proportional=221D psi=3C8 question=3F questiondown=BF quotedbl=22 quotedblbase=201E quotedblleft=201C quotedblright=201D quoteleft=2018
quoteleftreversed=201B quotereversed=201B quoteright=2019 quoterightn=149 quotesinglbase=201A quotesingle=27 racute=155 radical=221A ratio=2236 rcaron=159 rcedilla=157
rcommaaccent=157 rdblgrave=211 referencemark=203B reflexsubset=2286 reflexsuperset=2287 registered=AE reversedtilde=223D rho=3C1 rightangle=221F righttriangle=22BF
rinvertedbreve=213 sacute=15B scaron=161 scedilla=15F scircumflex=15D scommaaccent=219 second=2033 section=A7 semicolon=3B seven=37 seveneighths=215E sevenroman=2176
sfthyphen=AD shacyrillic=448 shchacyrillic=449 sheqel=20AA sigma=3C3 sigma1=3C2 sigmafinal=3C2 similar=223C six=36 sixroman=2175 slash=2F slong=17F softhyphen=AD
softsigncyrillic=44C space=20 sterling=A3 subset=2282 subsetnotequal=228A subsetorequal=2286 succeeds=227B suchthat=220B summation=2211 superset=2283 supersetnotequal=228B
supersetorequal=2287 tackdown=22A4 tackleft=22A3 tau=3C4 tbar=167 tcaron=165 tcedilla=163 tcommaaccent=163 tecyrillic=442 telephone=2121 tenroman=2179 thereexists=2203
therefore=2234 theta=3B8 theta1=3D1 thetasymbolgreek=3D1 thook=1AD thorn=FE three=33 threeeighths=215C threequarters=BE threeroman=2172 tildeoperator=223C timescircle=2297
tonefive=1BD tonesix=185 tonetwo=1A8 tpalatalhook=1AB trademark=2122 tsecyrillic=446 tshecyrillic=45B twelveroman=217B two=32 twodotenleader=2025 twodotleader=2025
tworoman=2171 twostroke=1BB twothirds=2154 uacute=FA ubreve=16D ucaron=1D4 ucircumflex=FB ucyrillic=443 udblacute=171 udblgrave=215 udieresis=FC udieresisacute=1D8
udieresiscaron=1DA udieresisgrave=1DC udieresismacron=1D6 ugrave=F9 uhorn=1B0 uhungarumlaut=171 uinvertedbreve=217 umacron=16B underscore=5F underscoredbl=2017 union=222A
universal=2200 uogonek=173 upsilon=3C5 upsilondieresis=3CB upsilondieresistonos=3B0 upsilontonos=3CD uring=16F ushortcyrillic=45E utilde=169 vecyrillic=432 verticalbar=7C
wcircumflex=175 weierstrass=2118 whitecircle=25CB won=20A9 wynn=1BF xi=3BE yacute=FD ycircumflex=177 ydieresis=FF yen=A5 yericyrillic=44B yhook=1B4 yicyrillic=457 yr=1A6
zacute=17A zcaron=17E zdot=17C zdotaccent=17C zecyrillic=437 zero=30 zeta=3B6 zhecyrillic=436 zstroke=1B6`
