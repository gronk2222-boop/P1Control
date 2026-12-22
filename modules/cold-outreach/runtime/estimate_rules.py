"""Conservative SPK prefilter. No network/model calls; group hints are not a full price database."""
import re

VERSION = "2.2"
# Official normative texts, group prefixes; material omitted where group is ambiguous.
RESOURCE_RULES = [
 ("09.1.01.01","Витражи","Алюминий"),
 ("09.3.04.03","Перегородки","Алюминий"),
 ("09.4.02.01","Двери",None),
 ("09.4.03.01","Окна","Дерево-алюминий"),
 ("09.4.03.05","Окна","Алюминий"),
 ("09.4.03.07","Окна",None),
 ("07.1.01.01","Двери","Металл"),
 ("203-8097","Двери","Дерево"), ("1.9-1-224","Окна","ПВХ"), ("1.7-2-265","Двери","Металл"), ("1.9-7-34","Двери","Дерево"), ("21.7-2-32","Двери","Металл"), ("21.7-2-36","Двери","Металл"),
 ("07.1.01.03","Двери","Металл"),
 ("11.2.02.01","Двери","Дерево"),
 ("11.2.02.02","Двери","Дерево"),
 ("11.2.02.04","Двери","Дерево"),
 ("11.3.01","Двери","ПВХ"),
 ("11.3.02","Окна","ПВХ"),
 ("11.3.03.15-1046","Перегородки","ПВХ"), ("11.3.03.15-1048","Перегородки","ПВХ"),
 ("11.2.07.03","Окна","Дерево"), ("11.2.07.04","Окна","Дерево"),
 ("11.2.07.06","Окна","Дерево"), ("11.2.07.07","Окна","Дерево"), ("11.2.01.04","Двери","Дерево"),
]
# Prefixes of work tables. No automatic product-price inference from work codes.
WORK_RULES = [
 ("09-03-022","Фонари",None),
 ("09-04-009","Витражи",None),
 ("09-04-010","Витражи",None),
 ("09-04-012","Двери","Металл"),
 ("1.11-3303-9","Двери","Металл"),
 ("09-04-013","Двери",None),
 ("09-04-015","Окна","Алюминий"),
 ("09-04-018","Витражи",None),
 ("10-01-034","Окна",None),
 ("10-01-047","Двери",None),
 ("10-01-016","Перегородки","ПВХ"),
 ("10-04-014","Перегородки",None),
 ("3.10-84","Окна","ПВХ"), ("3.9-74","Двери","Металл"), ("3.9-52","Перегородки",None), ("3.9-53","Витражи",None), ("3.9-54","Окна",None), ("3.9-25","Фонари",None), ("3.9-26","Фонари",None),
]
PRODUCTS = {"Окна":r"\b(?:окон(?:н\w*|\b)|окн[аоыуе]\b|окно\b|фрамуг\w*)",
 "Двери":r"\b(?:двер\w*|дпм|дмп|дпа|даб|дб)\b",
 "Витражи":r"\b(?:витраж\w*|витрин\w*|стоечно[- ]ригель\w*|спк)\b",
 "Перегородки":r"\bперегород\w*",
 "Фонари":r"\b(?:(?:зенитн\w*|оконн\w*|светопрозрачн\w*)\s+(?:\w+\s+){0,3}фонар\w*|фонарн\w*\s+(?:панел\w*|покрыти\w*))",
 "Фасады":r"\b(?:светопрозрачн\w*\s+фасад\w*|фасад\w*\s+светопрозрачн\w*)"}
MATERIALS = {"Алюминий":r"алюмин\w*|\bалюм\.?(?:\s|$)",
 "Металл":r"\b(?:металлическ\w*|сталь\w*|стальн\w*|стал[ьи]\b|железн\w*|дпм|дмп)\b",
 "ПВХ":r"\b(?:пвх|pvc|поливинилхлорид\w*|металлопластик\w*|пластиков\w*)\b",
 "Дерево":r"\b(?:деревян\w*|древесин\w*|массив\w*|шпон\w*)\b"}
FIRE = re.compile(r"противопожар|огнестойк|предел огнестойкости|\b(?:дмп|дпм|дпа)\b|\b(?:eiws|eis|eiw|ei|e)[\s-]*\d{2,3}\b",re.I)
REMOVE = re.compile(r"демонтаж|разборк|сняти|утилизац",re.I)
NEW = re.compile(r"поставк|приобрет|закупк|(?<!де)монтаж|установк|замен|изготовлен|устройств",re.I)
REPAIR = re.compile(r"ремонт|окраск|герметизац|регулировк|реставрац|мойк|очистк|обслуживан",re.I)
COMPONENT = re.compile(r"^\s*(?:(?:поставка|установка|замена|монтаж)\s+)?(?:оконн\w*\s+|дверн\w*\s+)?(?:ручк\w*|доводчик\w*|замк\w*|петл\w*|уплотнител\w*|подоконник\w*|откос\w*|отлив\w*|стеклопакет\w*|профил\w*|фурнитур\w*|нащельник\w*|решетк\w*|порог\w*|кронштейн\w*|анкер\w*)\b",re.I)
def _codes(s, rules):
    return [r for r in rules if re.search(r"(?<![\d.])"+re.escape(r[0])+r"(?!\d)",s)]
def classify_line(text, code=""):
    t=str(text).lower().replace("ё","е").replace("–","-").replace("—","-")
    # Keep code matching separate from words. Forms ГЭСН09-..., ФЕР09-..., ТСН3.9-... accepted.
    source=code+" "+t
    procurement_codes=re.findall(r"(?<![\d.])(?:25\.12\.10|22\.23\.14|16\.23\.11|43\.32\.10)(?:\.\d+)?(?:-\d+)?(?!\d)",source)
    resources=_codes(source,RESOURCE_RULES); works=_codes(source,WORK_RULES)
    p=[k for k,rx in PRODUCTS.items() if re.search(rx,t,re.I)]
    m=[k for k,rx in MATERIALS.items() if re.search(rx,t,re.I)]
    if re.search(r"дерево[- ]?алюмин",t):m=["Дерево-алюминий"]
    # Codes are candidate hints, not a way to override a contradictory description.
    cp=list(dict.fromkeys(r[1] for r in resources+works))
    cm=list(dict.fromkeys(r[2] for r in resources+works if r[2]))
    conflict=bool((p and cp and not set(p)&set(cp)) or (m and cm and not set(m)&set(cm)))
    has_product_text=bool(p)
    p=p or cp; m=m or cm
    if m==["ПВХ"] and not ("ПВХ" in cm or re.search(r"\b(?:пвх|pvc|поливинилхлорид\w*|металлопластик\w*)\b",t)):conflict=True
    if not p and procurement_codes:
        p=["Не определено"]
    if not p:return None
    if p==["Перегородки"] and not (set(m)&{"Алюминий","ПВХ"} or FIRE.search(t) or re.search(r"остеклен|светопрозрач|стеклян",t)) and not resources and not works:return None
    # Integrated doors are not independent priced items if they are explicitly included in one assembly.
    for primary, stem in [("Витражи","витраж"),("Перегородки","перегород")]:
        if primary in p and "Двери" in p and re.search(stem+r"\w*.*(?:с |без |в комплекте с |включая )[^;]*двер",t):p=[primary]
    if "Фонари" in p and "Окна" in p:p.remove("Окна")
    if re.search(r"\b(?:балконн\w* двер\w*|блок\w* балконн\w*)",t) and "Двери" in p and "Окна" in p:conflict=True
    fire=bool(FIRE.search(t) or any(r[0] in ("07.1.01.01","09-04-013") for r in resources+works))
    fire_rating=list(dict.fromkeys(x.upper().replace(" ","") for x in re.findall(r"\b(?:eiws|eis|eiw|ei|e)[\s-]*\d{2,3}\b",t,re.I)))
    if re.search(r"(?:дпм|дмп)[- ]?\d{1,2}[-/]\s*\d{2,3}",t) and not fire_rating:fire_rating=["Марка "+re.search(r"(?:дпм|дмп)[- ]?\d{1,2}[-/]\s*\d{2,3}",t)[0].upper()]
    if REMOVE.search(t):
        scope="Демонтаж / смешанная строка"; decision="review" if NEW.search(REMOVE.sub("",t)) else "excluded"; cost_kind="excluded"
    elif COMPONENT.search(t) or re.search(r"\b(?:мойка|мытье|обслуживание|регулировка)\b",t) or re.search(r"обрамлен\w*\s+проем\w*|гипсокартон\w*\s+перегород|перегород\w*\s+из\s+(?:гкл|гипсокартон)|светильник\w*",t):
        scope="Комплектующие / обслуживание";decision="excluded";cost_kind="excluded"
    elif REPAIR.search(t) and not re.search(r"поставк|замен|приобрет|закупк|изготовлен|установк",t):
        scope="Ремонт без подтверждённой замены";decision="excluded";cost_kind="excluded"
    elif conflict or len(p)!=1 or len(m)!=1 or (not has_product_text and (resources or works)):
        scope="Неоднозначный материал/изделие — сверить текст и код";decision="review";cost_kind="unknown"
    elif resources or works or NEW.search(t) or re.search(r"\b(?:оконн\w*|дверн\w*)\s+блок\w*|\bблок\w*\s+(?:оконн\w*|дверн\w*)|\b(?:дпм|дмп|дпа)\b|\bвитраж\w*\b",t):
        scope="Кандидат: новая конструкция";decision="match"
        cost_kind="work" if works or (re.search(r"(?<!де)монтаж|установк|устройств",t) and not re.search(r"поставк|изготовлен|приобрет",t)) else "product"
    else:
        scope="Вид работ не подтверждён";decision="review";cost_kind="unknown"
    # Anchors for retrieval; output the actual string rather than hallucinating dimensions/ratings.
    params={"fire_rating":fire_rating,"fire":fire,
        "dimensions":re.findall(r"\b\d{2,5}\s*[xх×]\s*\d{2,5}(?:\s*[xх×]\s*\d{2,5})?\b",t),
        "thermal":"Холодный" if re.search(r"холодн\w*|без термо",t) else "Тёплый" if re.search(r"тепл\w*|с термо(?:разрыв|встав|изоляц)",t) else "",
        "ral":re.findall(r"\bral\s*\d{4}\b",t,re.I),
        "leaves":re.findall(r"\b(?:одно|дву|двух|трех)(?:створчат|польн)\w*",t)}
    category=("Противопожарные · " if fire else "")+(m[0] if len(m)==1 else "Материал не определён")+" · "+(p[0] if len(p)==1 else "Изделие не определено")
    if not fire and p==["Двери"] and m==["Металл"] and re.search(r"техническ|служебн",t):category="Металл · Технические двери"
    return dict(products=p,materials=m or ["Не определён"],status=scope,decision=decision,cost_kind=cost_kind,codes=[r[0] for r in resources+works]+procurement_codes,params=params,category=category)
