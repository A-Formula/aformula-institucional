/* Regras de segurança por ATIVO (via, dose, associação, receituário). ES5, sem dependência.
 AFRegras.avaliar(f, ctx) -> [{nivel, codigo, ativo, texto, fonte}], bloqueios primeiro.
 Sem aviso NÃO quer dizer fórmula segura.
 "ativo" e "texto" trazem o nome digitado: escapar antes de pôr em HTML. */
(function (raiz, api) {
 if (typeof module === "object" && module.exports) module.exports = api; else raiz.AFRegras = api;
})(typeof window !== "undefined" ? window : this, (function () {
"use strict";
/* vias: O oral, S sublingual, T tópica, D transdérmica, V vaginal, R retal, N nasal, F oftálmica, J injetável, * todas
 nos ativos, @nome puxa uma lista de G; nos textos e fontes, $x puxa um trecho de M */
var G = {
 retin: "tretinoina|acido retinoico|acido trans retinoico|vitamina a acida|isotretinoina|acido 13 cis retinoico|adapaleno|acitretina|bexaroteno",
 anorex: "anfepramona|femproporex|mazindol|sibutramina|fentermina|fendimetrazina|mefenorex|aminorex",
 benzo: "alprazolam|bromazepam|clobazam|clonazepam|clordiazepoxido|cloxazolam|diazepam|flunitrazepam|lorazepam|midazolam|nitrazepam|oxazepam|bromazolam|brotizolam|camazepam|cetazolam|clonazolam|clorazepam|clorazepato|clotiazepam|delorazepam|diclazepam|estazolam|etizolam|fenazepam|flualprazolam|flubromazolam|fludiazepam|flunitrazolam|flurazepam|halazepam|haloxazolam|loflazepato de etila|loprazolam|lormetazepam|medazepam|nimetazepam|nordazepam|oxazolam|pinazepam|prazepam|remimazolam|temazepam|tetrazepam|triazolam",
 b1: "@benzo|modafinila|armodafinila|zolpidem|zopiclona|eszopiclona|zaleplona|triexifenidil|alfaxalona|alobarbital|amineptina|amobarbital|aprobarbital|butabarbital|butalbital|ciclobarbital|etclorvinol|etilanfetamina|etinamato|gbl|ghb|acido gama hidroxibutirico|glutetimida|lefetamina|lemborexante|meprobamato|mesocarbo|metiprilona|norcanfano|fencanfamina|pemolina|pentazocina|pentobarbital|pipradrol|pirovalerona|prolintano|propilexedrina|secbutabarbital|secobarbital|tiamilal|tiopental|vinilbital",
 a: "morfina|metadona|oxicodona|hidromorfona|petidina|fentanila|buprenorfina|tapentadol|nalbufina|anfetamina|dexanfetamina|lisdexanfetamina|metilfenidato|dronabinol|fenfluramina|acetilmetadol|alfacetilmetadol|alfameprodina|alfametadol|alfaprodina|alfentanila|alilprodina|anileridina|bezitramida|benzetidina|benzilmorfina|benzoilmorfina|betacetilmetadol|betameprodina|betametadol|betaprodina|butorfanol|clonitazeno|codoxima|dextromoramida|diampromida|dietiltiambuteno|difenoxilato|difenoxina|diidromorfina|dimefeptanol|metadol|dimenoxadol|dimetiltiambuteno|dioxafetila|dipipanona|drotebanol|etilmetiltiambuteno|etonitazeno|etoxeridina|fenadoxona|fenampromida|fenazocina|fenomorfano|fenoperidina|furetidina|hidrocodona|hidromorfinol|hidroxipetidina|isometadona|levofenacilmorfano|levometorfano|levomoramida|levorfanol|metazocina|metildesorfina|metildiidromorfina|metopona|mirofina|morferidina|morinamida|nicomorfina|noracimetadol|norlevorfanol|normetadona|normorfina|norpipanona|n oxicodeina|n oximorfina|opio|oripavina|oximorfona|piminodina|piritramida|proeptazina|properidina|racemetorfano|racemoramida|racemorfano|remifentanila|sufentanila|tebacona|tebaina|tilidina|trimeperidina|viminol|catina|clorfentermina|femetrazina|fenciclidina|fenetilina|levanfetamina|metilsinefrina|tanfetamina|nalorfina|nicocodina",
 a2: "codeina|tramadol|acetildiidrocodeina|dextropropoxifeno|diidrocodeina|etilmorfina|folcodina|nicodicodina|norcodeina|propiram",
 isrs: "sertralina|fluoxetina|paroxetina|citalopram|escitalopram|fluvoxamina|duloxetina|venlafaxina|desvenlafaxina",
 tric: "amitriptilina|nortriptilina|imipramina|clomipramina",
 imao: "tranilcipromina|moclobemida|selegilina|rasagilina",
 celec: "celecoxibe|celecoxib|celocoxibe",
 c1: "@isrs|@tric|@imao|@celec|acido valproico|valproato|divalproato|agomelatina|amantadina|aripiprazol|atomoxetina|biperideno|bupropiona|buspirona|carbamazepina|etoricoxibe|clorpromazina|clozapina|dissulfiram|donepezila|doxepina|fenitoina|gabapentina|pregabalina|haloperidol|lamotrigina|levetiracetam|litio|memantina|mirtazapina|naltrexona|olanzapina|oxcarbazepina|pimozida|pramipexol|primidona|quetiapina|risperidona|sulpirida|tetracaina|tianeptina|topiramato|trazodona|vortioxetina|ziprasidona|fenobarbital|perampanel|somatropina|acepromazina|amissulprida|amoxapina|asenapina|azaciclonol|beclamida|benactizina|benfluorex|benzoctamina|benzoquinamida|brexpiprazol|brivaracetam|butaperazina|butriptilina|captodiamo|caroxazona|cenobamato|ciclarbamato|ciclexedrina|ciclopentolato|cisaprida|clomacrano|clometiazol|clorexadol|clorprotixeno|clotiapina|dapoxetina|desflurano|desipramina|deutetrabenazina|dexetimida|dexmedetomidina|dibenzepina|dimetracrina|disopiramida|dixirazina|droperidol|ectilureia|emilcamato|enflurano|entacapona|estiripentol|etomidato|etossuximida|facetoperano|femprobamato|fenaglicodol|fenelzina|feniprazina|flufenazina|flumazenil|flupentixol|galantamina|halotano|hidrato de cloral|hidroclorbezetilamina|hidroxidiona|homofenazina|imicloprazina|imipraminoxido|iproclozida|isocarboxazida|isoflurano|isopropil crotonil ureia|lacosamida|leflunomida|levomepromazina|levomilnaciprana|lisurida|loxapina|lumiracoxibe|lurasidona|mavacanteno|maprotilina|meclofenoxato|mefenoxalona|mefexamida|mepazina|mesoridazina|metilnaltrexona|metilpentinol|metisergida|metixeno|metopromazina|metoxiflurano|mianserina|milnaciprana|miltefosina|minaprina|molnupiravir|moperona|naloxona|nefazodona|nialamida|nomifensina|noxiptilina|opipramol|oxibuprocaina|benoxinato|oxifenamato|oxipertina|paliperidona|parecoxibe|penfluridol|perfenazina|pergolida|periciazina|propericiazina|pipamperona|pipotiazina|proclorperazina|promazina|propanidina|propiomazina|propofol|protipendil|protriptilina|proximetacaina|ramelteona|reboxetina|ribavirina|rimonabanto|rivastigmina|rofecoxibe|ropinirol|rotigotina|rufinamida|sevoflurano|sultoprida|tacrina|teriflunomida|tetrabenazina|tiagabina|tiaprida|tioproperazina|tioridazina|tiotixeno|tolcapona|triclofos|trifluoperazina|trifluperidol|trimipramina|troglitazona|valdecoxibe|veraliprida|vigabatrina|vilazodona|zotepina|zuclopentixol|barbexaclona|barbital|metilfenobarbital|prominal|somapacitana|somatrogona|hormonio do crescimento",
 anab: "testosterona|metiltestosterona|nandrolona|oxandrolona|oximetolona|estanozolol|metenolona|mesterolona|gestrinona|boldenona|drostanolona|trembolona|clostebol|androstanolona|prasterona|dhea|deidroepiandrosterona|bolasterona|cloroxomesterona|deidroclormetiltestosterona|estanolona|etilestrenol|fluoximesterona|fluoximetiltestosterona|formebolona|metandienona|metandrostenolona|metandranona|metandriol|mibolerona|noretandrolona|oximesterona",
 antim: "acido clavulanico|acido fusidico|amoxicilina|azitromicina|bacitracina|cefalexina|ciprofloxacina|ciprofloxacino|claritromicina|clindamicina|cloranfenicol|dapsona|doxiciclina|eritromicina|gentamicina|isoniazida|limeciclina|metronidazol|minociclina|mupirocina|neomicina|nitrofurantoina|nitrofural|norfloxacina|norfloxacino|polimixina b|retapamulina|rifamicina|sulfadiazina|sulfametoxazol|tetraciclina|tirotricina|trimetoprima|vancomicina|acido nalidixico|acido oxolinico|acido pipemidico|amicacina|ampicilina|axetilcefuroxima|aztreonam|besifloxacino|brodimoprima|capreomicin|carbenicilina|cefaclor|cefadroxil|cefalotina|cefazolina|cefepima|cefodizima|cefoperazona|cefotaxima|cefoxitina|cefpodoxima|cefefpiroma|cefprozil|ceftadizima|ceftarolina fosamila|ceftobiprol|ceftriaxona|cefuroxima|clofazimina|clorfenesina|cloxacilina|dactinomicina|daptomicina|delamanide|dicloxacilina|difenilsulfona|diidroestreptomicina|diritromicina|doripenem|ertapenem|espectinomicina|espiramicina|estreptomicina|etambutol|etionamida|fosfomicina|ftalilsulfatiazol|gatifloxacina|gemifloxacino|gramicidina|imipenem|levofloxacina|linezolida|lincomicina|lomefloxacina|loracarbef|mandelamina|meropenem|metampicilina|miocamicina|mitomicina|moxifloxacino|netilmicina|nitroxolina|ofloxacina|oxacilina|oxitetraciclina|pefloxacina|piperacilina|pirazinamida|pristinamicina|protionamida|rifabutina|rifampicina|rifapentina|rosoxacina|roxitromicina|sulbactam|sulfacetamida|sulfadoxina|sulfaguanidina|sulfamerazina|sulfanilamida|sulfametizol|sulfametoxipiridazina|sulfametoxipirimidina|sulfatiazol|sultamicilina|tazobactam|tedizolida|teicoplanina|telitromicina|tianfenicol|ticarcilina|tigeciclina|tobramicina|trovafloxacina|besifloxacina|gatifloxacino|gemifloxacina|levofloxacino|lomefloxacino|moxifloxacina|ofloxacino|pefloxacino|rosoxacino|trovafloxacino|cefpiroma|ceftazidima|capreomicina|penicilina|benzilpenicilina|fenoximetilpenicilina|dihidroestreptomicina|clavulanato|cefadroxila|cefprozila",
 aine: "@celec|ibuprofeno|naproxeno|cetoprofeno|meloxicam|piroxicam|diclofenaco|nimesulida|acido mefenamico|indometacina|cetorolaco|etoricoxibe|acido acetilsalicilico|aas|tenoxicam|lornoxicam|aceclofenaco|diclofenac|etodolaco|loxoprofeno|flurbiprofeno|dexcetoprofeno|fenoprofeno|acemetacina|sulindaco|nabumetona|acido acetil salicilico",
 trip: "sumatriptana|naratriptana",
 ergo: "ergotamina|diidroergotamina",
 pde5: "sildenafila|sildenafil|tadalafila|tadalafil|vardenafila|vardenafil",
 nitr: "nitroglicerina|isossorbida|propatilnitrato",
 tireo: "levotiroxina|liotironina|triiodotironina|t3|t4",
 horm: "@tireo|estradiol|estriol|estrona|progesterona|hidrocortisona|cortisol|prednisona|prednisolona|dexametasona|ocitocina",
 diur: "furosemida|hidroclorotiazida|clortalidona|espironolactona|indapamida",
 glp1: "semaglutida|liraglutida|dulaglutida|tirzepatida|lixisenatida",
 cet: "cetamina|ketamina|escetamina",
 ata: "ata|acido tricloroacetico|acido tricloracetico",
 fu: "fluoruracila|fluorouracila|fluorouracil",
 /* "*x" casa pelo fim da palavra (denominação comum) */
 med: "*sartana|*sartan|*vastatina|*vastatin|*floxacina|*floxacino|*floxacin|*azolam|*azepam|*prazol|*prazole|*pril|*olol|*dipino|*gliptina|*gliflozina|*glutida|*glitazona|*ciclovir|*conazol|*conazole|*nidazol|*bendazol|*cilina|*cillin|*ciclina|*micina|*bactam|*penem|*triptana|*oxetina|*triptilina|*pramina|*barbital|*trozol|*setrona|*xabana|*gatrana|*metasona|*profeno|*oxicam|*caina|*azosina|*fibrato|*dronato|*dronico|*tiazida|*lukaste|*navir|*buvir|*tegravir|*tinibe|*ciclibe|*mabe|*trexato|*platina|*rubicina|*taxel|*mustina|*citabina|*gestrel|*estradiol|*relina|*fungina|*xaparina|minoxidil|metformina|orlistate|orlistat|dipirona|metamizol|paracetamol|acetaminofeno|ciclobenzaprina|carisoprodol|diacereina|nistatina|clotrimazol|ivermectina|finasterida|dutasterida|clonidina|metildopa|colchicina|digoxina|varfarina|escopolamina|hioscina|hiosciamina|homatropina|atropina|loperamida|efedrina|pseudoefedrina|ergometrina|metilergometrina|noopept|benzidamina|insulina|anlodipina|amlodipina|verapamil|diltiazem|amiodarona|propafenona|hidralazina|carvedilol|ezetimiba|genfibrozila|clopidogrel|ticlopidina|prasugrel|ticagrelor|cilostazol|pentoxifilina|trimetazidina|ivabradina|heparina|amilorida|glibenclamida|gliclazida|glimepirida|glipizida|clorpropamida|repaglinida|nateglinida|acarbose|exenatida|ranitidina|cimetidina|famotidina|nizatidina|sucralfato|domperidona|metoclopramida|bromoprida|prucaloprida|trimebutina|pinaverio|mebeverina|racecadotrila|bisacodil|dexclorfeniramina|clorfeniramina|difenidramina|dimenidrinato|loratadina|desloratadina|cetirizina|levocetirizina|fexofenadina|ebastina|bilastina|rupatadina|hidroxizina|prometazina|ciproeptadina|cetotifeno|meclizina|meclozina|cinarizina|flunarizina|betaistina|salbutamol|fenoterol|formoterol|salmeterol|terbutalina|ipratropio|tiotropio|teofilina|aminofilina|bamifilina|acebrofilina|ambroxol|bromexina|guaifenesina|carbocisteina|dropropizina|levodropropizina|dextrometorfano|fenilefrina|nafazolina|oximetazolina|budesonida|ciclesonida|fluticasona|mometasona|deflazacorte|triancinolona|fluocinolona|clobetasol|metilprednisolona|cortisona|fludrocortisona|orfenadrina|tizanidina|baclofeno|tiocolchicosideo|alopurinol|febuxostate|probenecida|benzbromarona|metotrexato|azatioprina|ciclosporina|tacrolimo|sirolimo|everolimo|micofenolato|hidroxicloroquina|cloroquina|sulfassalazina|mesalazina|tansulosina|alfuzosina|silodosina|oxibutinina|tolterodina|solifenacina|darifenacina|mirabegrona|fenazopiridina|bicalutamida|flutamida|ciproterona|tamoxifeno|raloxifeno|clomifeno|exemestano|cabergolina|bromocriptina|danazol|anastrozole|drospirenona|gestodeno|medroxiprogesterona|noretisterona|dienogeste|tibolona|didrogesterona|megestrol|promestrieno|estrogenios conjugados|gonadotrofina|propiltiouracil|tiamazol|metimazol|desmopressina|calcitriol|alfacalcidol|ranelato de estroncio|levodopa|carbidopa|benserazida|piracetam|vimpocetina|vinpocetina|nicergolina|terbinafina|griseofulvina|anfotericina|ciclopirox|nitazoxanida|praziquantel|levamisol|permetrina|oseltamivir|lamivudina|zidovudina|efavirenz|hidroxiureia|capecitabina|ciclofosfamida|imatinibe|isometepteno|ondansetron|acido ursodesoxicolico|ursodiol|udenafila|lodenafila|vareniclina|nicotina|enalaprilato|nifedipina|sotalol|labetalol|montelucaste|clorfenamina|bronfeniramina|butilescopolamina|epinefrina|norepinefrina|adrenalina|dopamina|dobutamina|desonida|brimonidina|dorzolamida|bimatoprosta|latanoprosta|travoprosta|clonixina|clonixinato|algestona|clormadinona|cefixima|cefdinir|temozolomida|acitretin|etofenamato|fenilbutazona|propifenazona|dipiridamol|quinidina|buflomedil|hidroxiprogesterona|nomegestrol|estrogenos conjugados",
 sero: "triptofano|5 htp|5 hidroxitriptofano|hiperico|hypericum perforatum|erva de sao joao|griffonia simplicifolia"
}, M = {
 E: " é de uso externo: não pode ir por via oral ou sublingual. Troque a via para tópica ou retire.",
 R: " Retire da fórmula.", U: " Retire um dos dois.", S: " Reavalie a associação.", V: " A validar pelo farmacêutico.",
 X: "Sem norma específica localizada: a validar pelo farmacêutico", C: "Conferência de unidade: a validar pelo farmacêutico",
 B: "Bula ", F: "Formulário Nacional, 3ª ed. (RDC 1.025/2026): ", P: "Portaria SVS/MS 344/1998, ", L: "Listas da Portaria 344/1998 (RDC 1.052/2026), ", D: "RDC 67/2007, "
};
/* código;nível (1 bloqueia, 2 alerta);vias;ativos;texto;fonte */
var S = [
"EXT-HIDROQUINONA;1;OS;hidroquinona;{a}$E;$BTri-Luma e Solaquin",
"EXT-FLUORURACILA;1;OS;@fu;{a} manipulada$E;$BEfurix",
"EXT-IMIQUIMODE;1;OSVRF;imiquimode|imiquimod;{a} é só para a pele, nunca boca, vagina, ânus ou olhos. Troque a via.;$BIxium",
"EXT-PODOFILO;1;OSF;podofilina|podofilotoxina;{a} é só para a pele e é tóxica se ingerida. Troque a via.;$BWartec",
"EXT-ATA;1;OSRNF;@ata;{a} é cáustico e queima mucosas. Use só na pele ou retire.;Farmacopeia Brasileira, 6ª ed., IF026-00",
"EXT-PERMANGANATO;1;OSNF;permanganato de potassio;{a} é cáustico e tóxico se ingerido. Use só na pele, diluído.;$FPermanganato de potássio",
"EXT-FORMULARIO;1;OS;peroxido de benzoila|benzoato de benzila|iodopovidona|pvpi|coaltar|alcatrao de hulha|acido borico|agua boricada|nitrato de prata|sulfadiazina de prata|sulfeto de selenio;{a}$E;$Fmonografia do ativo, uso externo",
"EXT-BULA;1;OS;acido salicilico|acido azelaico|clobetasol|permetrina;{a}$E;$BDuofilm, Azelan, Psorex ou Nedax",
"EXT-CONFREI;1;OS;confrei|symphytum officinale;Confrei é proibido por via oral (tóxico para o fígado). Use só na pele ou retire.;Portaria SVS/MS 19/1992, IN 2/2014",
"EXT-FORMOL;1;OSTVRNF;formol|formaldeido;{a} não pode ser entregue ao consumo em farmácia.$R;RDC 36/2009, art. 1º",
"EXT-ARNICA;2;OS;arnica|arnica montana;Arnica fitoterápica é de uso na pele. Troque a via.$V;IN 2/2014, Arnica montana",
"EXT-CLOREXIDINA;2;OS;clorexidina;Clorexidina não é para engolir. Se for bochecho, escolha a forma enxaguatório.;$FClorexidina",
"EXT-CAUSTICOS;2;OSVRNF;acido tioglicolico|hidroxido de potassio|acido glicolico|acido mandelico|acido kojico|resorcina|fenol|cantaridina|dimetilsulfoxido|dmso;{a} pode queimar mucosas. Confirme a via.;$X",
"EXT-MINOXIDIL-PCT;2;OS;minoxidil;Minoxidil em % é a solução do couro cabeludo, que não se engole. Para via oral, informe a dose em mg.;$BRegaine 5%",
"MUC-OLHO;1;F;@retin|hidroquinona|acido salicilico|acido azelaico|peroxido de benzoila|clobetasol|minoxidil|permetrina|benzoato de benzila;{a} não pode ser aplicado nos olhos. Troque a via ou retire.;$BVitacid, Differin, Solaquin, Duofilm, Azelan, Psorex, Regaine e Nedax, $Fuso externo",
"MUC-OLHO-AVALIAR;2;F;@fu|clorexidina|coaltar|calamina|mentol|canfora|salicilato de metila|capsaicina;{a} pode lesar o olho. Confirme a indicação e a concentração.;$X",
"MUC-OLHO-PRATA;1;F;nitrato de prata;Nitrato de prata acima de 1% pode cegar. Reduza para 1% ou retire.;$FNitrato de prata 1%, solução oftálmica",
"MUC-MUCOSA;2;VRN;@retin|@fu|hidroquinona|acido salicilico|peroxido de benzoila|minoxidil|permetrina|podofilina|podofilotoxina|clorexidina|coaltar;{a} pode irritar a mucosa. Confirme se a via é mesmo esta.;$BVitacid, Differin, Duofilm, Nedax e Wartec, $FClorexidina",
"MUC-ATA-CASA;2;TV;@ata;{a} é cáustico: só o profissional aplica, nunca o paciente em casa.;PCDT IST 2022, Ministério da Saúde",
"SIS-ORLISTATE;2;STDVRN;orlistate|orlistat;Orlistate age dentro do intestino e não funciona por esta via. Troque para oral.;$BXenical",
"UNI-PCT-ORAL;2;OS;;{a} está em %, mas a forma é em unidades. Informe mg ou mcg por unidade.;$C",
"UNI-TIREOIDE;2;OS;@tireo;{a} em mg? Hormônio da tireoide costuma ser em mcg. Confira a unidade.;$C",
"UNI-COBALTO;2;OS;cobalto;Cobalto em mg? Ele não está nos minerais da IN 28/2018. Confira o ativo e a unidade.;$C",
"PRO-RETINOIDE;1;OSR;@retin;A farmácia não pode manipular {a} para uso interno. Use o industrializado ou troque para tópico.;$Part. 29",
"PRO-ISOTRETINOINA;1;TDVN;isotretinoina|acido 13 cis retinoico;É proibido manipular isotretinoína tópica. Troque por outro retinoide tópico.;$Part. 30, parágrafo único",
"PRO-C3;1;*;talidomida|ftalimidoglutarimida|lenalidomida|pomalidomida;É proibido manipular {a} em farmácia.$R;$Part. 29",
"PRO-PROSCRITOS;1;*;cocaina|dimetocaina|metanfetamina|dmaa|dmba|fenilpropanolamina|norefedrina|dexfenfluramina|dinitrofenol|dnp|estricnina|etretinato|fenibut|lindano|terfenadina|kratom|mitragyna speciosa|mitraginina|salvia divinorum|erythroxylum coca|papaver somniferum|datura suaveolens;{a} é de uso proibido no Brasil.$R;$Llistas E e F",
"PRO-SARM;1;*;sarm|sarms|ostarina|ostarine|enobosarm|mk 2866|mk2866|ligandrol|lgd 4033|lgd4033|cardarina|cardarine|gw 501516|gw501516|testolone|rad 140|rad140|ibutamoren|mk 677|mk677|laxosterone;{a} tem uso e manipulação proibidos pela Anvisa.$R;RE Anvisa 791/2021, Resolução CFM 2.333/2023, art. 3º, V",
"PRO-MISOPROSTOL;1;*;misoprostol;Misoprostol só pode ser usado em hospital cadastrado.$R;$LC1, adendo 4",
"PRO-SOLVENTES;1;*;cloroformio|cloreto de etila;{a} é proibido em medicamentos.$R;$LB1, adendo 3.1, e D2, adendo 2",
"PRO-SOLVENTES-ORAL;1;OSN;diclorometano|cloreto de metileno|tricloroetileno;{a} é proibido por via oral ou inalação.$R;$LB1, adendo 6",
"PRO-NITRITOS;1;*;nitrito de isobutila|nitrito de isopentila|nitrito de isopropila;{a} é proibido para fins médicos.$R;$LC1, adendo 8",
"PRO-CETAMINA;2;*;@cet;{a} exige Notificação de Receita B e só pode ser usada em estabelecimento de saúde, não em casa. Confirme o local.;$LB1, adendo 14",
"PRO-CANNABIS;2;*;cannabis|canabidiol|cbd|thc;Derivado de Cannabis segue norma própria. Confirme com a farmácia.$V;$Llistas C1 e E, RDC 1.015/2026",
"PRO-GLP1;2;*;@glp1;{a} tem restrição para manipular e exige receita com retenção. Confirme com a farmácia.$V;Nota Técnica Anvisa 200/2025, IN 360/2025",
"PRO-NOOTROPICO;2;*;noopept;Não localizamos registro de {a} na Anvisa. Confirme se a farmácia pode manipular.$V;RDC 204/2006, art. 5º",
"IDX-ESTREITO;2;OS;acido valproico|aminofilina|carbamazepina|ciclosporina|clindamicina|clonidina|clozapina|colchicina|digoxina|fenitoina|litio|minoxidil|oxcarbazepina|prazosina|primidona|teofilina|varfarina|verapamil;{a} tem margem de segurança estreita. Confira a dose: só farmácia habilitada manipula.;$DAnexo II, itens 2.3 e 2.4",
"CTL-A;2;*;@a;{a} exige Notificação de Receita A (amarela).;$Llistas A1 a A3",
"CTL-A2;2;*;@a2;{a}: até 100 mg por unidade, Receita de Controle Especial em 2 vias. Acima, Notificação A.;$LA2, adendo",
"CTL-B1;2;*;@b1;{a} exige Notificação de Receita B (azul).;$Llista B1",
"CTL-B2;2;*;@anorex;{a} exige Notificação de Receita B2.;$Llista B2, RDC 50/2014, art. 5º",
"CTL-C1;2;*;@c1;{a} exige Receita de Controle Especial em 2 vias.;$Llistas C1, C5 e B1 (adendos)",
"CTL-BENZIDAMINA;2;*;benzidamina;{a} nesta forma exige Receita de Controle Especial em 2 vias.;$LC1, adendo 7",
"CTL-SEM-RETENCAO;2;*;carisoprodol|loperamida;{a} é substância controlada: exige receita médica, sem retenção.;$LB1, adendo 16, e C1, adendo 2",
"CTL-C2;2;TD;@retin;{a} exige receita médica e cuidado na gravidez.;$Part. 30",
"CTL-C5;2;*;@anab;{a} exige receita médica controlada. O CFM veda uso para estética, massa muscular ou desempenho.;$Llista C5, Resolução CFM 2.333/2023, art. 3º",
"CTL-D1;2;*;@ergo|efedrina|pseudoefedrina|ergometrina|diidroergometrina|dihidroergotamina|etafedrina|acido lisergico|oleo de sassafras|safrol|isosafrol|piperonal|piperidina|acido fenilacetico|acido antranilico|acido n acetilantranilico|oleo da pimenta longa|oleo de pimenta longa;{a} exige receita médica.;$Llista D1",
"CTL-ANTIMICROBIANO;2;*;@antim;{a} é antimicrobiano: receita em 2 vias, com retenção, válida por 10 dias.;RDC 471/2021, IN 360/2025",
"NUT-MEDICAMENTO;1;*;@a|@a2|@b1|@anorex|@c1|@retin|@anab|@antim|@aine|@trip|@ergo|@pde5|@nitr|@horm|@diur|@glp1|@cet|@fu|@med|imiquimode|imiquimod|hidroquinona|misoprostol;Nutricionista não pode prescrever {a}, que é medicamento. Retire ou encaminhe ao médico.;Lei 8.234/1991, art. 4º, VII, Resolução CFN 656/2020, art. 1º",
"NUT-FITOTERAPICO;2;*;uva ursi|cimicifuga|actaea racemosa|equinacea|echinacea purpurea|ginkgo|ginkgo biloba|hiperico|hypericum perforatum|erva de sao joao|kava kava|piper methysticum|serenoa repens|saw palmetto|tanaceto|tanacetum parthenium|valeriana|valeriana officinalis;{a} é fitoterápico de venda sob prescrição médica. Confirme se o nutricionista pode prescrever.$V;IN 2/2014, Resoluções CFN 656/2020 e 680/2021"
];
/* associação na mesma fórmula. código;nível;vias;grupo A;grupo B (vazio = dois do A);texto;fonte */
var A = [
"ASS-ANOREX-2;1;*;@anorex;;É proibido juntar dois inibidores de apetite: {a} e {b}. Deixe só um.;$Part. 47",
"ASS-ANOREX-OUTRO;1;*;@anorex;@benzo|@diur|@horm|@anab|@c1|metformina|orlistate|bisacodil|sene|cascara sagrada;É proibido juntar {a} com {b}. Deixe o inibidor de apetite sozinho.;$Part. 47",
"ASS-ANSIOLITICO;1;*;@benzo;clonidina|metildopa|prazosina|atropina|escopolamina|hiosciamina|homatropina|beladona|atropa belladonna;É proibido juntar {a} com {b} na mesma fórmula.$U;$Part. 48",
"ASS-IMAO;1;OSDJ;@imao;@isrs|@trip|ciclobenzaprina|tramadol;{a} com {b} é contraindicado (síndrome serotoninérgica).$U;$Bsertralina, duloxetina, Musculare, Sumax e Tramal",
"ASS-IMAO-NATURAL;2;OSDJ;@imao;@sero;{a} com {b} pode causar síndrome serotoninérgica.$U$V;$Bduloxetina",
"ASS-SEROTONINA;2;OSDJ;@isrs;@trip|@tric|@sero|tramadol|litio;{a} com {b} soma efeito na serotonina.$S;$Bduloxetina e sertralina",
"ASS-CICLOBENZAPRINA;2;OSDJ;ciclobenzaprina;@isrs|@tric|tramadol|bupropiona|verapamil;{a} com {b} aumenta o risco de síndrome serotoninérgica.$S;$BMusculare",
"ASS-NITRATO;1;OSDJ;@pde5;@nitr;{a} com {b} é contraindicado: queda grave de pressão.$U;$BViagra",
"ASS-ERGOT;1;OSDJ;@ergo;@trip;{a} com {b} é contraindicado: contração forte dos vasos.$U;$BSumax",
"ASS-PIMOZIDA;1;OSDJ;pimozida;sertralina;Pimozida com sertralina é contraindicado.$U;$Bsertralina",
"ASS-AINE-2;2;OSDJ;@aine;;{a} e {b} são dois anti-inflamatórios: mais risco para estômago e rins. Deixe só um.;$Bmeloxicam, Celebra e Biprofenid",
"ASS-AINE-RISCO;2;OSDJ;@aine;varfarina|litio|metotrexato;{a} com {b} aumenta o risco de sangramento ou intoxicação.$S;$Bmeloxicam",
"ASS-VARFARINA;2;OSDJ;varfarina;paracetamol|metronidazol|miconazol|eritromicina|cetoconazol|vitamina k|vitamina k1|vitamina k2|vitamina e|carbamazepina|fenitoina;{b} altera o efeito da varfarina. Reavalie e acompanhe o INR.;$DAnexo VIII",
"ASS-OPIOIDE;2;OSDJ;@a2|morfina|metadona|oxicodona|buprenorfina|tapentadol;@benzo|pregabalina|gabapentina;{a} com {b} pode deprimir a respiração.$S;$Bpregabalina e Tramal"
];
/* máximo por dia em mg, via oral. ativos:máximo:bula (* RDC 67/2007, # RDC 50/2014) */
var T = "paracetamol|acetaminofeno:4000:paracetamol;ibuprofeno:3200:Alivium;naproxeno:1500:Naprosyn;dipirona|metamizol:4000:Novalgina;meloxicam:15:meloxicam;cetoprofeno:300:Biprofenid;@celec:400:Celebra;ciclobenzaprina:60:Musculare;tramadol:400:Tramal;sertralina:200:sertralina;duloxetina:120:duloxetina;pregabalina:600:pregabalina;gabapentina:3600:Neurontin;metformina:2550:Glifage;orlistate|orlistat:360:Xenical;sumatriptana:300:Sumax;sildenafila|sildenafil:100:Viagra;diacereina:100:diacereína;minoxidil:100:*;carbonato de litio:2700:*;femproporex:50:#;fentermina:60:#;anfepramona:120:#;mazindol:3:#;sibutramina:15:#";
/* suplemento (adulto). ativos:mg/dia:t = todos os conselhos, senão só CRN; m = mineral elementar:mg por UI */
var U = "vitamina a|retinol|palmitato de retinol:2.62361:t:0.0003003;vitamina d|vitamina d3|colecalciferol:0.05:t:0.000025;vitamina b6|piridoxina:98.6:t;vitamina b3|niacina|niacinamida|nicotinamida|acido nicotinico:35:t;zinco:29.59:tm;selenio:0.31975:tm;cobre:8.97552:tm;iodo:0.91902:tm;manganes:1.66:tm;cromo:0.25:tm;boro:8.866:tm;cafeina:200:t;ferro:34.31:m;calcio:1534.67:m;magnesio:350:m;vitamina c|acido ascorbico:1916.02;vitamina e:1000::1;vitamina b1|tiamina:2.02;vitamina b2|riboflavina:2.74;vitamina b5|acido pantotenico:5.64;vitamina b12|cianocobalamina|metilcobalamina:0.00994;biotina:0.045;melatonina:0.21;teanina:250;coenzima q10|coq10:200;curcumina:130;resveratrol:165;quercetina:280;rutina:0.6;taurina:2000;carnitina:2000;creatina:3000;inositol:2000;gaba:300;ribose:2500;glutamina:5000;glutationa:500;condroitina:600;glucosamina|glicosamina:750;msm:900";
/* sal: a dose pode não ser do elemento, não compara */
var SAL = "sulfato|gluconato|cloreto|citrato|oxido|carbonato|malato|dimalato|treonato|acetato|lactato|fumarato|iodeto|selenito|fosfato|taurato|sulfeto|carnosina".split("|");
/* marca ou sinônimo: vale como o ativo (marcas conferidas no cadastro aberto da Anvisa) */
var MARCA = "clonazepam:rivotril;alprazolam:frontal,apraz;bromazepam:lexotan,somalium;diazepam:valium;lorazepam:lorax;midazolam:dormonid;flunitrazepam:rohypnol;cloxazolam:olcadil;clobazam:frisium,urbanil;nitrazepam:sonebon;flurazepam:dalmadorm;estazolam:noctal;clordiazepoxido:psicosedin;zolpidem:stilnox,lioram,patz,noctiden,insonox;zopiclona:imovane;eszopiclona:prysma;modafinila:stavigile;metilfenidato:ritalina,concerta;lisdexanfetamina:venvanse,juneve;triexifenidil:artane;fenobarbital:gardenal,edhanol;carisoprodol:mioflex;morfina:dimorf;oxicodona:oxycontin;metadona:mytedom;petidina:dolantina;buprenorfina:restiva;fentanila:durogesic;codeina:codein;codeina paracetamol:tylex;tramadol:tramal,sylador;tramadol paracetamol:ultracet;sibutramina:reductil,biomag,sibus;anfepramona:inibex,hipofagin,dualid;femproporex:desobesi;mazindol:absten;sertralina:zoloft,tolrest,assert,sertraline;fluoxetina:prozac,daforin,verotina,fluoxetine;paroxetina:aropax,pondera,paxil;citalopram:cipramil,procimax;escitalopram:lexapro,reconter,exodus;fluvoxamina:luvox;duloxetina:cymbalta,velija;venlafaxina:efexor,venlift;desvenlafaxina:pristiq;bupropiona:wellbutrin,zyban,bup;naltrexona bupropiona:contrave;amitriptilina:tryptanol,amytril;nortriptilina:pamelor;imipramina:tofranil;clomipramina:anafranil;tranilcipromina:parnate;moclobemida:aurorix;selegilina:jumexil,niar;rasagilina:azilect;mirtazapina:remeron;trazodona:donaren;vortioxetina:brintellix;agomelatina:valdoxan;tianeptina:stablon;buspirona:ansitec;atomoxetina:strattera;celecoxibe:celebra;etoricoxibe:arcoxia;acido valproico:depakene;divalproato:depakote;carbamazepina:tegretol;oxcarbazepina:trileptal;fenitoina:hidantal;lamotrigina:lamictal;topiramato:topamax;levetiracetam:keppra;gabapentina:neurontin;pregabalina:lyrica;primidona:primid;quetiapina:seroquel;olanzapina:zyprexa;risperidona:risperdal;aripiprazol:abilify;haloperidol:haldol;clorpromazina:amplictil;levomepromazina:neozine;sulpirida:equilid,dogmatil;clozapina:leponex;periciazina:neuleptil;litio:carbolitium;donepezila:eranz;memantina:ebix;rivastigmina:exelon;pramipexol:sifrol;ropinirol:requip;biperideno:akineton;amantadina:mantidan;naltrexona:revia;dissulfiram:antietanol;loperamida:imosec;benzidamina:benflogin;testosterona:durateston,deposteron,androgel,nebido,androxon,testosterone;nandrolona:deca durabolin;oximetolona:hemogenin;mesterolona:proviron;gestrinona:dimetrose;somatropina:norditropin,genotropin,saizen,omnitrope;isotretinoina:roacutan,acnova,isotretinoin;tretinoina:vitacid,vesanoid,retin a,tretinoin,atra;adapaleno:differin;acitretina:neotigason;semaglutida:ozempic,wegovy,rybelsus;liraglutida:victoza,saxenda;dulaglutida:trulicity;tirzepatida:mounjaro;amoxicilina:amoxil;amoxicilina acido clavulanico:clavulin;azitromicina:zitromax;cefalexina:keflex;ciprofloxacino:cipro;claritromicina:klaricid;clindamicina:dalacin;metronidazol:flagyl;sulfametoxazol trimetoprima:bactrim;levofloxacino:levaquin,tavanic;moxifloxacino:avalox;doxiciclina:vibramicina;ceftriaxona:rocefin;cefuroxima:zinnat;nitrofurantoina:macrodantina;fosfomicina:monuril;mupirocina:bactroban;benzilpenicilina:benzetacil;fenoximetilpenicilina:pen ve oral;ampicilina:binotal;rifamicina:rifocina;limeciclina:tetralysal;norfloxacino:floxacin;diclofenaco:cataflam,voltaren;piroxicam:feldene;nimesulida:nisulid,scaflam;acido mefenamico:ponstan;cetorolaco:toragesic,toradol;cetoprofeno:profenid;ibuprofeno:advil,alivium;naproxeno:flanax,naprosyn;meloxicam:movatec;acido acetilsalicilico:aspirina;aceclofenaco:proflam;tenoxicam:tilatil;paracetamol:tylenol;dipirona:novalgina,anador;ciclobenzaprina:miosan,musculare;escopolamina:buscopan;sildenafila:viagra;tadalafila:cialis;vardenafila:levitra;isossorbida:isordil,monocordil;propatilnitrato:sustrate;sumatriptana:sumax;naratriptana:naramig;levotiroxina:puran t4,synthroid,euthyrox,levoid;furosemida:lasix;espironolactona:aldactone;clortalidona:higroton;metformina:glifage;orlistate:xenical,lipiblock;losartana:cozaar;rosuvastatina:crestor;atorvastatina:lipitor,citalor;sinvastatina:zocor;varfarina:marevan;rivaroxabana:xarelto;apixabana:eliquis;clopidogrel:plavix;alopurinol:zyloric;finasterida:propecia,proscar;dutasterida:avodart;clonidina:atensina;omeprazol:losec;esomeprazol:nexium;letrozol:femara;anastrozol:arimidex;clomifeno:clomid,indux;cabergolina:dostinex;prednisona:meticorten;prednisolona:prelone;dexametasona:decadron;betametasona:celestone,diprospan;minoxidil:regaine,loniten;misoprostol:cytotec,prostokos;imiquimode:ixium,aldara;fluoruracila:efurix,5fu,5 fu;hidroxicloroquina:plaquinol;metoclopramida:plasil;domperidona:motilium;ondansetrona:vonau,zofran;fluconazol:zoltec;ivermectina:revectina;acido tricloroacetico:tca;hidroquinona:hydroquinone;peroxido de benzoila:peroxido benzoila,benzoila peroxido,benzoyl peroxide;5 htp:5htp".split(";");
var I28 = "IN 28/2018, Anexo IV";

function n(s) {
 s = String(s == null ? "" : s).toLowerCase();
 if (s.normalize) s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
 return s.replace(/[^a-z0-9%]+/g, " ").replace(/^ +| +$/g, "");
}
/* termo inteiro, nunca pedaço */
function tem(nome, ts) {
 if (!ts.re) {
  for (var i = 0, a = [], f = []; i < ts.length; i++) if (ts[i].charAt(0) === "*") f.push(ts[i].slice(1)); else a.push(ts[i]);
  ts.re = new RegExp("(^| )(" + a.join("|") + (f.length ? "|[a-z0-9]+(" + f.join("|") + ")" : "") + ")( |$)");
 }
 return ts.re.test(nome);
}
/* nome para comparar: "sem cafeína" não é cafeína; levodopa da mucuna e bisabolol não são medicamento */
function chave(a) {
 var s = n(a).replace(/^d ?3$/, "vitamina d3").replace(/\bvit /, "vitamina ").replace(/\b(sem|livre de) [a-z0-9]+/g, "").replace(/\b(mucuna\b).*/, "$1").replace(/\bbisabolol\b/g, ""), i, p;
 for (i = 0; i < MARCA.length; i++) if (tem(s, (p = MARCA[i])[1]) && !tem(s, p[0])) return { n: s + " " + p[0][0], de: p[0][0] };
 return { n: s };
}
var VIAS = [["O", /\b(oral|bucal|interno)\b/], ["S", /\bsublingual\b/], ["T", /\b(topic[ao]|cutane[ao]|capilar|dermatologic[ao]|externo|ungueal)\b/], ["D", /\btransdermic[ao]\b/], ["V", /\b(intra)?vaginal\b/], ["R", /\bretal\b/], ["N", /\b(intra)?nasal\b/], ["F", /\b(oftalmic[ao]|ocular)\b/], ["J", /\b(injetavel|intramuscular|subcutane[ao]|(intra|endo)venos[ao])\b/]];
/* uma letra; "" = via ausente ou ambígua. Enxaguatório não é via oral */
function via(f) {
 var v = n(f.via), fo = n(f.forma), g = "", i;
 for (i = 0; i < VIAS.length; i++) if (VIAS[i][1].test(v)) g += VIAS[i][0];
 if (!v && /\b(capsulas?|comprimidos?|xarope|softgel)\b/.test(fo)) g = "O";
 if (g === "O" && /\b(bochechos?|enxaguatorio|enxague|colutorio|gargarejo|orabase|gel bucal)\b/.test(fo)) g = "";
 return g.length === 1 ? g : "";
}
function base(c) { return /^\s*(excipiente|base\b|ve[ií]culo)|qsp/i.test(c.ativo) || /qsp/i.test(c.dose || "") || /^(creme|gel|locao|serum|pomada|shampoo|solucao|capsula|sabor|aroma|corante|edulcorante|essencia|xarope)( |$)/.test(n(c.ativo)); }
/* "Gel de testosterona" é ativo, não base. Excipiente, sabor e afins nunca */
function ativoNaBase(c) {
 var k = n(c.ativo), i;
 if (/^(excipiente|veiculo|sabor|aroma|corante|edulcorante|essencia)/.test(k)) return false;
 for (k = chave(c.ativo).n, i = 0; i < S.length; i++) if (S[i].a && tem(k, S[i].a)) return true;
 return false;
}
function homeo(c) { return /\b\d+ ?(ch|dh|lm)\b/.test(n(c.ativo) + " " + n(c.dose)); }
function solida(f) { return /\b(capsulas?|comprimidos?|tabletes?|drageas?|pastilhas?|gomas?|softgel|saches?|strips?|ovulos?|supositorios?)\b/.test(n(f.forma)); }
function num(s) { if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, ""); return parseFloat(s.replace(",", ".")); }
/* só dose inequívoca (faixa = a maior); "mg/kg", "ou" e texto livre dão null */
function dose(d) {
 var s = String(d || "").toLowerCase().replace(/[µμ]/g, "u").replace(/\([^)]*\)/g, "").replace(/^\s*até\s+/, "").replace(/\bu\.\s?i\.?/, "ui").replace(/(\d)\s*mil\s*ui\b/, "$1.000 ui"),
  m = /^\s*([\d.,]+)\s*(?:(?:-|–|a|até)\s*([\d.,]+)\s*)?(g|mg|mcg|ug|ui|%)\s*(?:(?:\/|por)\s*(?:dose|c[aá]psula|c[aá]ps?|unidade|comprimido|sach[eê]))?\s*\.?\s*$/.exec(s), q;
 if (!m) return null;
 q = num(m[2] || m[1]);
 return q > 0 ? { q: q, u: { ug: "mcg", ui: "UI" }[m[3]] || m[3], mg: q * ({ g: 1000, mg: 1, mcg: 0.001, ug: 0.001 }[m[3]] || 0) } : null;
}
var NUM = { uma: 1, um: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12, quinze: 15, trinta: 30, sessenta: 60, noventa: 90 };
var MOM = "manha|cafe|desjejum|almoco|tarde|jantar|noite|deitar|dormir|ceia";
function grupo(m) { return /manha|cafe|desjejum/.test(m) ? "m" : /almoco|tarde/.test(m) ? m : "n"; }
/* "pela manhã e outra à noite": soma as tomadas ligadas por "e"; 1 se houver dúvida */
function momentos(s, u) {
 s = s.replace(/\bou (conforme|a criterio|segundo|de acordo)\b.*/, "");
 if (/\b(ou|nao|exceto|evit\w*|lav\w*|retir\w*|remov\w*|enxagu\w*)\b/.test(s)) return u;
 s = s.replace(new RegExp("\\bmanha (?:a |ao |apos o |no )?(almoco|tarde) e "), "manha e $1 e ");
 var ini = new RegExp("\\b(" + MOM + ")\\b(?: \\w+){0,3}? e ((?:\\w+ ){0,5}?)(" + MOM + ")\\b"), m, t = u, visto = "";
 while ((m = ini.exec(s))) {
  var a = grupo(m[1]), b = grupo(m[3]), q = /\b([1-6])\b(?! ?(h|hs|horas?|min|minutos?|ml|gotas?)\b)/.exec(m[2]);
  if (visto.indexOf(a) < 0) visto += a + " ";
  if (visto.indexOf(b) < 0) { visto += b + " "; t += q ? +q[1] : /\boutr[ao]\b/.test(m[2]) ? 1 : u; }
  s = s.slice(m.index + m[0].length - m[3].length);
 }
 return t;
}
/* por dia; 1 se não der para ler com certeza; 0 se não for diário. Em faixa de frequência vale a menor, que é certa */
function porDia(f) {
 var s = n(String(f.posologia || "").replace(/(\d)\s*\/\s*(\d)/g, "$1 em $2")), v = [], u = [], un = 0, re, m, q;
 if (/\b(por|na) semana\b|\b(semanal|semanais|quinzenal|mensal|alternados)\b|\bpor mes\b|\bdia sim (e )?(1 |um )?(dia )?nao\b/.test(s)) return 0;
 s = s.replace(/\b[a-z]+\b/g, function (x) { return NUM.hasOwnProperty(x) ? NUM[x] : x; });
 s = s.replace(/\b(\d+) (?:a|ou|ate|e) (\d+) ?(dias?|semanas?|mes|meses|anos?|min|minutos?|ml|copos?|refeicoes)\b/g, " "); /* duração, não frequência */
 s = s.replace(/\b(a cada|cada) (\d+) (?:a|ou|ate) (\d+) ?(h|hs|horas)\b/g, "a cada $3 h").replace(/\b(entre|das|as|por|durante|apos) (as )?(\d+) ?(?:h|hs|horas)? (a|as|e|ou|ate) (as )?(\d+) ?(h|hs|horas)\b/g, " ");
 s = s.replace(/\b(\d+) (?:a|ou|ate) (\d+) ?(x|vez|vezes|doses?|capsulas?|comprimidos?|saches?)\b/g, function (_, a, b, c) { return Math.min(a, b) + " " + c; });
 if (/\b\d+ (a|ou|ate|e) \d+\b/.test(s.replace(/\b[ae] cada\b/g, ""))) return 1;
 re = /\b(\d+) ?(x|vez(?:es)?|doses?|capsulas?|comprimidos?|saches?)( (?:(?:ao|por|no|cada) )?(?:dia|diari[ao]s?|diariamente)\b)?/g;
 while ((m = re.exec(s))) { q = +m[1]; if (m[3]) { if (v.indexOf(q) < 0) v.push(q); if (/^[cs]/.test(m[2])) un = 1; } else if (/^[cs]/.test(m[2])) u.push(q); }
 re = /\b(?:(\d+) em|a cada) (\d+) ?(?:h|hs|horas)\b/g;
 while ((m = re.exec(s))) { q = 24 / m[2]; if ((m[1] && m[1] !== m[2]) || q % 1) return 1; if (v.indexOf(q) < 0) v.push(q); }
 if (!v.length && (m = /\b(?:(bid|b i d)|(tid|t i d))\b/.exec(s))) v.push(m[1] ? 2 : 3);
 if (!v.length) return momentos(s, u[0] || 1);
 return v.length === 1 && u.length < 2 ? v[0] * (un ? 1 : u[0] || 1) : 1;
}
function br(x) { var p = String(Math.round(x * 1000) / 1000).split("."); return p[0].replace(/\B(?=(\d{3})+$)/g, ".") + (p[1] ? "," + p[1] : ""); }
function mg(x) { return x < 0.1 || (x > 0.24 && x < 1 && x !== 0.6) ? br(x * 1000) + " mcg" : br(x) + " mg"; }

var REGRAS = [], NV = ["", "bloqueia", "alerta"], i, p, a;
function ativos(s) { while (/@/.test(s)) s = s.replace(/@(\w+)/g, function (_, k) { return G[k]; }); return s ? s.split("|") : null; }
function trecho(s) { return s.replace(/\$([A-Z0-9])/g, function (_, k) { return M[k]; }); }
function cod(p, t) { return p + t[0].toUpperCase().replace(/ /g, "-"); }
function reg(r) { REGRAS.push({ codigo: r.cod, nivel: NV[r.nv], vias: r.vias, ativos: r.a || [], com: r.b || [], texto: r.tx, fonte: r.fo }); return r; }
function monta(l, par) { l = l.split(";"); return reg({ cod: l[0], nv: +l[1], vias: l[2], a: ativos(l[3]), b: par ? ativos(l[4]) : null, tx: trecho(l[par ? 5 : 4]), fo: trecho(l[par ? 6 : 5]) }); }
for (i = 0; i < S.length; i++) S[i] = monta(S[i]);
for (i = 0; i < A.length; i++) A[i] = monta(A[i], 1);
T = T.split(";"); U = U.split(";");
for (i = 0; i < MARCA.length; i++) { p = MARCA[i].split(":"); MARCA[i] = [[p[0]], p[1].split(",")]; }
for (i = 0; i < T.length; i++) { p = T[i].split(":"), a = ativos(p[0]); T[i] = reg({ cod: cod("TET-", a), nv: 2, vias: "OS", a: a, max: +p[1], tx: "Máximo por dia: " + mg(+p[1]), fo: p[2] === "*" ? M.D + "Anexo VIII" : p[2] === "#" ? "RDC 50/2014, art. 3º" : M.B + p[2] }); }
for (i = 0; i < U.length; i++) { p = U[i].split(":"); a = ativos(p[0]); U[i] = reg({ cod: cod("SUP-", a), nv: 2, vias: "OS", a: a, max: +p[1], todos: /t/.test(p[2]), min: /m/.test(p[2]), ui: +p[3] || 0, tx: "Limite de suplemento por dia: " + mg(+p[1]) + (/t/.test(p[2]) ? "" : " (só nutricionista)"), fo: I28 }); }
var MASSA = reg({ cod: "UNI-MASSA", nv: 2, vias: "TDV", tx: "{a} está em massa, mas falta o peso final. Informe em % ou \"qsp 1 g\".", fo: M.C }),
 ESTERIL = reg({ cod: "EST-ESTERIL", nv: 2, vias: "FJ", tx: "Esta via exige preparo estéril. Confirme se a farmácia é habilitada.", fo: M.D + "Anexo IV" });

function pct(d) { return d && d.u === "%"; }
function mg1(d) { return d && d.mg >= 1; }
var SE = {
 "CTL-BENZIDAMINA": function (d, f, g) { return g !== "V" && !/\b(po|solucao ginecologica|spray|pastilhas?|drops|colutorio|enxaguatorio|pasta|dentifricio|gel)\b/.test(n(f.forma)); },
 "EXT-MINOXIDIL-PCT": pct, "MUC-OLHO-PRATA": function (d) { return pct(d) && d.q > 1; },
 "UNI-PCT-ORAL": function (d, f) { return pct(d) && solida(f); }, "UNI-TIREOIDE": mg1, "UNI-COBALTO": mg1
};

/* conferência de dose para QUALQUER prescritor: zero não sai, e número que não cabe na forma pede confirmação.
   Não é limite clínico (isso é do prescritor): pega erro de digitação e de unidade (mg no lugar de mcg). */
var DOSE0 = reg({ cod: "DOSE-ZERO", nv: 1, vias: "*", tx: "{a}: a dose não pode ser zero.", fo: "Conferência de dose" }),
 DOSEX = reg({ cod: "DOSE-ALTA", nv: 2, vias: "*", tx: "{a}: dose muito acima do usual. Confira o número e a unidade (mcg, mg ou g).", fo: "Conferência de dose" }),
 CONF = " Confira o número e a unidade (mcg, mg ou g).";
function avaliar(f, ctx) {
 f = f || {};
 var out = [], visto = {}, g = via(f), nutri = /^\s*crn/i.test((ctx && ctx.conselho) || ""), todos = f.componentes || [], cs = [], fo = n(f.forma), vezes, tot, conta, tx, i, j, k, c, d, q, r, x;
 function add(r, a, tx, b, ci) {
  var id = r.cod + "|" + n(a) + "|" + n(b); if (visto[id]) return; visto[id] = 1;
  out.push({ nivel: NV[r.nv], codigo: r.cod, ativo: a, texto: (tx || r.tx).replace(/\{([ab])\}/g, function (_, k) { return k === "a" ? a : b; }), fonte: r.fo, comp: ci == null ? null : ci });
 }
 function cabe(r) { return r.vias === "*" || (g && r.vias.indexOf(g) >= 0); }
 for (i = 0; i < todos.length; i++) if ((c = todos[i]) && c.ativo && !homeo(c) && (!(x = base(c)) || ativoNaBase(c))) {
  k = chave(c.ativo); d = dose(c.dose);
  cs.push({ a: String(c.ativo).replace(/^\s+|\s+$/g, "") + (k.de ? " (" + k.de.replace(/ (?!de |acido |g$)/g, " + ") + ")" : ""), n: k.n, d: x && d && d.u === "g" ? null : d, i: i, r: x ? "" : String(c.dose || "") }); /* na base, g é o peso total */
 }
 vezes = porDia(f);
 if (vezes && fo && !solida(f)) vezes = 1; /* a dose pode ser por mL */
 for (i = 0; i < cs.length; i++) {
  c = cs[i]; d = c.d; x = false;
  if (/^\s*0+(?:[.,]0+)?\s*(?:g|mg|mcg|ug|µg|ui|u\.i\.|%)?\s*$/i.test(c.r)) add(DOSE0, c.a, "", "", c.i);
  else if (d && !pct(d) && d.mg && (!g || /[OS]/.test(g))) {
   q = /\b(capsulas?|comprimidos?|drageas?|softgel|ovulos?|supositorios?)\b/.test(fo) ? 2000 : solida(f) ? 30000 : 100000; /* sachê e goma levam gramas */
   if (d.mg >= q) add(DOSEX, c.a, "{a}: " + br(d.q) + " " + d.u + (q === 2000 ? " por unidade não cabe em cápsula ou comprimido." : " é muito acima do usual.") + CONF, "", c.i);
  }
  if ((k = parecido(c.n))) out.push({ nivel: "alerta", codigo: "GRAFIA", ativo: c.a, texto: c.a + ": confira a grafia. Parece " + k + ", que tem regra própria de receita.", fonte: "Conferência de nome" });
  for (j = S.length - 1; j >= 0; j--) { /* NUT vem antes e cala o receituário */
   r = S[j];
   if (/^NUT/.test(r.cod) && !nutri || x && /^(CTL|IDX)/.test(r.cod) || !cabe(r) || r.a && !tem(c.n, r.a) || SE[r.cod] && !SE[r.cod](d, f, g)) continue;
   if (r.cod === "NUT-MEDICAMENTO") x = true;
   add(r, c.a);
  }
 }
 /* o mesmo ativo em duas linhas, ou com dois nomes, soma */
 if (vezes && /[OS]/.test(g)) for (j = 0; j < T.length + U.length; j++) {
  x = j < T.length; r = x ? T[j] : U[j - T.length]; tot = 0; k = [];
  var longe = !x && !r.todos && !nutri; /* limite de suplemento não vale para médico: só avisa quando passa de 1.000 vezes, sinal de mg no lugar de mcg */
  for (i = 0; i < cs.length; i++) {
   c = cs[i]; d = c.d;
   if (!d || pct(d) || !tem(c.n, r.a) || (r.min && tem(c.n, SAL)) || k.length && /\bchiro\b/.test(c.n)) continue; /* D-chiro é outro inositol: não soma */
   q = (!x && d.u === "UI" ? d.q * r.ui : d.mg) * vezes;
   if (q) { tot += q; k.push(c); }
  }
  if (!k.length || tot <= r.max * (longe ? 1000 : x || nutri ? 1.005 : 1.05)) continue; /* folga de 5% para o médico (zinco 30 x 29,59) */
  d = k[0].d; conta = ""; q = !x && d.u === "UI";
  for (i = 0; i < k.length; i++) conta += (i ? " + " : "") + br(k[i].d.q) + " " + k[i].d.u;
  if (k.length > 1) conta = (vezes > 1 ? "(" + conta + ")" : conta) + (vezes > 1 ? " × " + vezes + " por dia" : "") + " = " + (q ? br(Math.round(tot / r.ui)) + " UI" : mg(tot));
  else if (vezes > 1) conta += " × " + vezes + " por dia = " + br(d.q * vezes) + " " + d.u;
  if (longe) add(DOSEX, k[0].a, "{a}: " + conta + " por dia é muito acima do usual." + CONF, "", k[0].i);
  else if (x) add(r, k[0].a, "{a}: " + conta + ". O máximo por dia é " + mg(r.max) + ". Reduza a dose ou a frequência.");
  else add(r, k[0].a, "{a}: " + conta + ". O limite de suplemento é " + (q ? br(Math.round(r.max / r.ui)) + " UI" : mg(r.max)) + " por dia" + (r.min ? ", em mineral elementar" : "") + ". " + (nutri ? "Reduza a dose." : "Confirme se a dose alta é intencional."));
 }
 for (j = 0; j < A.length; j++) if (cabe(r = A[j]))
  for (i = 0; i < cs.length; i++) for (k = r.b ? 0 : i + 1; k < cs.length; k++)
   if (cs[i].n !== cs[k].n && tem(cs[i].n, r.a) && tem(cs[k].n, r.b || r.a)) add(r, cs[i].a, "", cs[k].a);
 if (cabe(MASSA) && !solida(f) && /\b(creme|gel|pomada|locao|serum|emulsao|unguento|pasta)\b/.test(fo)) {
  tx = f.quantidade + ";" + f.posologia; for (i = 0; i < todos.length; i++) tx += ";" + (todos[i] || {}).dose;
  if (!/\d\s*(g|gramas?|ml|kg)\b|\/\s*(g|ml|dose)\b|\b(pumps?|cliques?)\b/i.test(tx)) for (i = 0; i < cs.length; i++) if ((d = cs[i].d) && !pct(d) && d.u !== "g") add(MASSA, cs[i].a);
 }
 if (cs.length && cabe(ESTERIL)) add(ESTERIL, "");
 return out.sort(function (a, b) { return (a.nivel === "alerta") - (b.nivel === "alerta"); });
}
/* grafia: "clonazepan" não casa com nada e passaria sem aviso. Nome a uma letra de um controlado ou antimicrobiano pede conferência */
var CTL = null;
function perto(a, b) { /* no máximo uma letra trocada, a mais ou a menos */
 if (Math.abs(a.length - b.length) > 1 || a.charAt(0) !== b.charAt(0)) return false;
 for (var i = 0; i < a.length && a.charAt(i) === b.charAt(i); i++);
 return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}
function parecido(nome) {
 var i, k, p = nome.split(" ");
 if (!CTL) { CTL = ativos("@a|@a2|@b1|@c1|@anorex|@anab|@antim|@retin"); for (i = 0; i < MARCA.length; i++) if (tem(MARCA[i][0][0], CTL)) CTL = CTL.concat(MARCA[i][1]); CTL = CTL.filter(function (x) { return x.length > 6 && x !== "tacrina" && x !== "metixeno" && /^[a-z]+$/.test(x); }); } /* tacrina e metixeno ficam a uma letra de taurina e metileno */
 if (tem(nome, CTL)) return "";
 for (i = 0; i < p.length; i++) if (p[i].length > 6) for (k = 0; k < CTL.length; k++) if (p[i] !== CTL[k] && perto(p[i], CTL[k])) return CTL[k];
 return "";
}
/* A mesma pessoa toma tudo: as associações por via sistêmica também valem entre fórmulas diferentes da receita. É sempre
   alerta (o que é proibido "na mesma fórmula" continua só dentro de cada uma). Devolve {de, com, texto, fonte}, de/com = posição. */
function cruzar(lista) {
 var fs = (lista || []).map(function (f) {
  var g = via(f || {}); if (!g || "OSDJ".indexOf(g) < 0) return [];
  return ((f && f.componentes) || []).filter(function (c) { return c && c.ativo && !homeo(c) && (!base(c) || ativoNaBase(c)); }).map(function (c) { return { a: String(c.ativo).trim(), n: chave(c.ativo).n }; });
 }), out = [], visto = {}, i, k, j, r;
 function olha(x, y, p, q) {
  if (x.n === y.n || !tem(x.n, r.a) || !tem(y.n, r.b || r.a)) return;
  var id = r.cod + "|" + [x.n, y.n].sort().join("|"); if (visto[id]) return; visto[id] = 1;
  out.push({ nivel: "alerta", codigo: r.cod, de: Math.min(p, q), com: Math.max(p, q), texto: r.tx.replace(/\{([ab])\}/g, function (_, z) { return z === "a" ? x.a : y.a; }), fonte: r.fo });
 }
 for (i = 0; i < fs.length; i++) for (k = i + 1; k < fs.length; k++) for (j = 0; j < A.length; j++) if ((r = A[j]).vias === "OSDJ")
  fs[i].forEach(function (x) { fs[k].forEach(function (y) { olha(x, y, i, k); if (r.b) olha(y, x, k, i); }); });
 return out;
}
return { versao: "2026-12-29b", avaliar: avaliar, cruzar: cruzar, regras: REGRAS };
})());
