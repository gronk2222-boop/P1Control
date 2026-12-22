"""Recognize printed local estimate layouts before generic imports.
Never aggregate mirror/internal tabs. Numbers are from documented row/column coordinates.
"""
import io,re
from decimal import Decimal
from openpyxl import load_workbook
from estimate_rules import classify_line

def txt(v):return str(v).strip() if v is not None else ""
def num(v):
    if isinstance(v,(int,float)) and not isinstance(v,bool):return round(float(v),2)
    try:return float(txt(v).replace(" ","").replace(",","."))
    except ValueError:return None
def quantity(v):
    try:return float(txt(v).replace(" ","").replace(",","."))
    except ValueError:return None
def ispos(v):return bool(re.fullmatch(r"\d+(?:[.,]\d+)?",txt(v)))
def primary(s):return txt(s).split("\n")[0]
def normqty(q,u):
    if q is None:return q,u
    m=re.match(r"^(\d+)\s+(шт\.?|м2|м²|компл\.?|м)\b",u,re.I)
    return (round(q*int(m[1]),8),m[2]) if m else (q,u)
def classify_safe(desc,code):
    # Work in a doorway/wall, on a component or accessory is not a new block.
    t=desc.lower()
    if re.search(r"наличник|доводчик|антипаник|экстренного открывания|дверн\w* прибор|дверн\w* петель|откос|подоконн|водоотлив|отлив\w*|накладн\w* профил|лента\s+(?:паро|гидро|уплотн)|уголок\s+из|профиль\s+направляющий|заделк\w* .*проем|герметизац|решетк|кронштейн",t) and not re.search(r"^(?:(?:поставка|установка|монтаж|изготовление)\s+)?(?:блок\w*\s+(?:двер\w*|окон\w*)|(?:алюминиев\w*|пвх)\s+(?:витраж\w*|окн[аоыуе]\b|двер(?:ь|и|ей)\b)|витраж\w*|оконн\w*\s+блок|дверн\w*\s+блок|окн[аоыуе]\b|двер(?:ь|и|ей)\b)",t):
        return None
    if re.search(r"^установка блоков .*дверн\w* проем",t):
        # wall material is not block material; section/positive resource needed below
        desc="Установка дверных блоков"
    if re.search(r"демонтаж|разборка",code,re.I):
        info=classify_line(desc,primary(code))
        if info:info.update(status="Демонтаж по коду позиции",decision="excluded",cost_kind="excluded")
        return info
    return classify_line(desc,primary(code))
def rowitem(info,desc,code,loc,section,pos,q,u,price,total,basis,kind=None):
    if not info:return None
    qn,un=normqty(q,u)
    result=dict(info,locator=loc,excerpt=desc,raw=desc,section=section,position_id=pos,source_code=primary(code),quantity_value=q,unit=u,normalized_quantity=qn,normalized_unit=un,unit_price=price,amount=total,amount_basis=basis,eligible=info["decision"]=="match" and (q is None or q>0) and (total is None or total>=0))
    if kind and info["decision"]=="match":result["cost_kind"]=kind
    count=re.search(r"\b(\d+)\s*двер(?:ей|и|ь)\b",desc,re.I)
    area=re.search(r"площадь\s+(\d+(?:[.,]\d+)?)\s*м[2²]",desc,re.I)
    if count:result["piece_count"]=int(count[1]);result["piece_basis"]="явное количество в описании"
    elif qn is not None and un.rstrip(".").lower()=="шт":result["piece_count"]=qn;result["piece_basis"]="нормализованное количество штук"
    elif qn is not None and area and un.lower() in ("м2","м²") and qn>0:
        a=float(area[1].replace(",","."));n=qn/a if a>0 else 0
        if n>0 and abs(n-round(n))<0.00001:result["piece_count"]=round(n);result["piece_basis"]="количество м² / площадь одного блока"

    if q is not None and q<0 or total is not None and total<0:
        result.update(status="Минусовая корректировка ресурса",decision="excluded",eligible=False,cost_kind="excluded")
    return result
def analyze_special(raw, make_report):
    w=load_workbook(io.BytesIO(raw),read_only=True,data_only=True)
    records=[];layout=[];scope_names=[];candidates=0
    for s in w:
        if s.title.lower().startswith(("source","src","smtres","etalonres","rv_data")):continue
        preview=list(s.iter_rows(min_row=1,max_row=min(60,s.max_row),max_col=18,values_only=True))
        fmt=None;header=None
        for i,r in enumerate(preview):
            st=re.sub(r"\s+"," "," ".join(txt(x).lower() for x in r))
            if "наименование работ и затрат" in st and "шифр расценки" in st and "всего затрат в текущем уровне цен" in st:fmt="ТСН-2001";header=i+1;break
            if "наименование работ и затрат" in st and "шифр расценки" in st and "стоимость в текущих ценах" in st:fmt="ТЕР";header=i+1;break
            if "наименование работ и затрат" in st and "шифр стоимостного норматива" in st and "всего затрат" in st:fmt="СН-2012";header=i+1;break
            if "наименование работ и затрат" in st and "обоснование" in st and "сметная стоимость" in st:
                if any("всего в текущем уровне цен" in " ".join(txt(v).lower() for v in x) for x in preview[i:i+5]):fmt="ГРАНД";header=i+1;break
        if fmt:
            if s.max_row>50000:raise ValueError("Сметный лист превышает безопасный предел 50 000 строк.")
            rows=list(s.iter_rows(min_row=header+1,max_col=18,values_only=True));layout.append(fmt);scope_names.append(s.title)
            section="";blocks=[];active=None
            for i,r in enumerate(rows,header+1):
                a,b,c=map(txt,r[:3])
                if a.lower().startswith("раздел:") or a.lower().startswith("раздел ") or a.lower().startswith("итого по разделу"):
                    if a.lower().startswith("раздел"):section=a
                if ispos(a) and b and c and (txt(r[7]) if fmt=="ГРАНД" else txt(r[3])):
                    active={"r":r,"i":i,"section":section,"sub":[]};blocks.append(active)
                elif active is not None and not a and (c or num(r[9]) is not None or num(r[8]) is not None):active["sub"].append((i,r))
            # Correct parent-child scopes when the resource precisely identifies material, but not based on wall text.
            for k,block in enumerate(blocks):
                r=block["r"];i=block["i"];a,b,c=map(txt,r[:3]);desc=primary(c);code=b
                q=quantity(r[10] if fmt=="ГРАНД" else r[4]);u=txt(r[7] if fmt=="ГРАНД" else r[3]);info=classify_safe(desc,code)
                child=bool(re.fullmatch(r"\d+[.,]\d+",a))
                if info and fmt in ("ТЕР","ТСН-2001") and not child and info["decision"]=="review" and "Двери" in info["products"]:
                    for ch in blocks[k+1:]:
                        cr=ch["r"]
                        if not txt(cr[0]).startswith(a+",") and not txt(cr[0]).startswith(a+"."):break
                        qch=quantity(cr[4]);ci=classify_safe(primary(cr[2]),txt(cr[1]))
                        if ci and ci["decision"]=="match" and qch is not None and qch>0 and ci["products"]==["Двери"]:
                            info=classify_line("Установка дверных блоков "+("деревянных" if ci["materials"]==["Дерево"] else ci["materials"][0]),primary(b));break
                if not info:continue
                total=None;price=None;kind=None;basis=""
                if fmt=="ГРАНД":
                    total=num(r[15]);price=num(r[13]);basis="графы 14/16, текущий уровень цен"
                    for si,sr in block["sub"]:
                        if txt(sr[2]).lower().startswith("всего по позиции") and num(sr[15]) is not None:
                            total=num(sr[15]);basis=f"строка {si}, «Всего по позиции», графа P";break
                elif fmt in ("ТЕР","ТСН-2001"):
                    total=num(r[10]);basis="графа K, стоимость в текущих ценах"
                    # Parent totals include resource costs and corrections; never add children to them.
                    if not child:
                        sub=list(block["sub"])
                        for ch in blocks[k+1:]:
                            if not txt(ch["r"][0]).startswith(a+",") and not txt(ch["r"][0]).startswith(a+"."):break
                            sub.extend(ch["sub"])
                        for si,sr in sub:
                            if (not txt(sr[2]) or txt(sr[2]).lower().strip(":")=="всего по позиции") and num(sr[9]) is not None:
                                total=num(sr[9]);basis=f"строка {si}, графа J, итог позиции с ресурсами";kind="assembly"
                    if child and total is not None and q not in (0,None):price=round(total/q,2)
                    # Explicit positive standalone resource (base price not used).
                else:
                    total=num(r[9]);basis="графа J, всего затрат"
                    if not child:
                        for si,sr in block["sub"]:
                            if not txt(sr[2]) and num(sr[8]) is not None:
                                total=num(sr[8]);basis=f"строка {si}, графа I, итог позиции с ресурсами";kind="assembly"
                item=rowitem(info,desc,code,f"{s.title}, строка {i}",block["section"],a,q,u,price,total,basis,kind)
                if item:records.append(item)
        elif s.title.lower()=="расчет стоимости ресурсов" and any("ресурсная ведомость" in " ".join(txt(x).lower() for x in r) for r in preview[:5]):
            # Only separate resource detail for СН-2012. Its material costs are already included in parent assembly totals.
            if s.max_row>50000:raise ValueError("Ресурсная ведомость превышает 50 000 строк.")
            sec=""
            for i,r in enumerate(s.iter_rows(max_col=6,values_only=True),1):
                code,desc,u=map(txt,r[:3]);q=quantity(r[3]);p=num(r[4]);a=num(r[5])
                if code.lower().startswith("раздел:"):sec=code
                if not code or not desc or not u or q is None or a is None:continue
                info=classify_safe(desc,code)
                if info and info["decision"]=="match":
                    x=rowitem(info,desc,code,f"{s.title}, строка {i}",sec,code,q,u,p,a,"графа F, ресурсная стоимость (включена в общую смету)","product")
                    if x:records.append(x)
    w.close()
    if not layout:return None
    # Resource calculation is a supplementary detail only for the matching СН layout.
    return make_report(records,layout,scope_names)

def report(rows,layout,sheets,version,filename,stamp):
    product={};works={};assembly={};cats={}; warnings=["Сметные суммы до итоговых начислений; не НМЦК. Ведомости, служебные листы и отдельные комплектующие не суммируются."]
    counted=0
    for x in rows:
        if not x["eligible"]:continue
        k=x["products"][0]+" · "+x["materials"][0];cat=x["category"];kind=x["cost_kind"]; val=x["amount"]
        if val is None:continue
        bucket=assembly if kind=="assembly" else works if kind=="work" else product
        bucket[k]=round(bucket.get(k,0)+val,2);c=cats.setdefault(cat,{"products":0.0,"works":0.0,"assembly":0.0,"positions":0})
        c["products" if kind=="product" else "works" if kind=="work" else "assembly"]+=val;c["positions"]+=1;counted+=1
    # Only add independent product/work components; assembly parent overrides inclusive category amounts.
    groups={k:round(product.get(k,0)+works.get(k,0),2) for k in set(product)|set(works)}
    for k,v in assembly.items():
        # If a whole inclusive position total was recovered, it is the aggregate, NOT product + parent.
        groups[k]=v
    if assembly:warnings.append("Комплексные итоги включают ресурсы; стоимость изделий внутри них отдельно, не прибавлять к комплексу.")
    dec="Подходит по смете" if any(x["eligible"] for x in rows) else "Требует проверки" if any(x["decision"]=="review" for x in rows) else "Не подходит по документу"
    return dict(decision=dec,categories=cats,product_groups=product,work_groups=works,assembly_groups=assembly,groups=groups,total=round(sum(groups.values()),2) if counted else None,counted=counted,unpriced=sum(x["amount"] is None for x in rows),review=sum(x["decision"]=="review" for x in rows),rows=rows,model_candidates=[x["locator"] for x in rows if x["decision"]=="review"],review_evidence=[dict(locator=x["locator"],text=x["excerpt"],codes=x["codes"],context=[{"text":x["section"]}],reason=x["status"]) for x in rows if x["decision"]=="review"],warnings=warnings,protocol=version,document=filename,analyzed_at=stamp,layouts=layout,sheets=sheets)
