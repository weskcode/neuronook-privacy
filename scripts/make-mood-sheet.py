"""Writes src/assets/mood-tracker-template.xlsx. Run: python3 scripts/make-mood-sheet.py"""
import datetime
import pathlib
import zipfile
from xml.sax.saxutils import escape

DAYS = 365
WEEKS = 53
RATINGS = ["Sleep", "Stress", "Mood", "Motivation", "Connection", "Energy"]
FIRST = (datetime.date(2027, 1, 1) - datetime.date(1899, 12, 30)).days
HEAD, DATE, RATE, NOTE, MEAN = 1, 2, 3, 4, 5


def text(ref, value, style=0):
    return f'<c r="{ref}" s="{style}" t="inlineStr"><is><t>{escape(value)}</t></is></c>'


def number(ref, value, style):
    return f'<c r="{ref}" s="{style}"><v>{value}</v></c>'


def formula(ref, body, cached, style):
    kind = "" if isinstance(cached, int) else ' t="str"'
    return f'<c r="{ref}" s="{style}"{kind}><f>{escape(body)}</f><v>{cached}</v></c>'


def row(index, cells):
    return f'<row r="{index}">{"".join(cells)}</row>'


def scale(cells, low, high, priority):
    return (
        f'<conditionalFormatting sqref="{cells}"><cfRule type="colorScale" priority="{priority}"><colorScale>'
        '<cfvo type="num" val="1"/><cfvo type="num" val="3"/><cfvo type="num" val="5"/>'
        f'<color rgb="{low}"/><color rgb="FFFFFFFF"/><color rgb="{high}"/></colorScale></cfRule></conditionalFormatting>'
    )


def sheet(rows, widths, last, extra=""):
    cols = "".join(f'<col min="{i}" max="{i}" width="{w}" customWidth="1"/>' for i, w in enumerate(widths, 1))
    hard, easy = "FFF2B8A0", "FFA9D3B5"
    colors = (
        scale(f"B2:B{last}", hard, easy, 1) + scale(f"C2:C{last}", easy, hard, 2) + scale(f"D2:G{last}", hard, easy, 3)
    )
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
        f'</sheetView></sheetViews><cols>{cols}</cols><sheetData>{"".join(rows)}</sheetData>{colors}{extra}</worksheet>'
    )


def log_sheet():
    last = DAYS + 1
    heads = ["Date", *RATINGS, "Note"]
    rows = [row(1, [text(f"{'ABCDEFGH'[i]}1", head, HEAD) for i, head in enumerate(heads)])]
    for i in range(2, last + 1):
        first = number("A2", FIRST, DATE) if i == 2 else formula(f"A{i}", f"A{i - 1}+1", FIRST + i - 2, DATE)
        rows.append(row(i, [first, *(f'<c r="{c}{i}" s="{RATE}"/>' for c in "BCDEFG"), f'<c r="H{i}" s="{NOTE}"/>']))
    rule = (
        '<dataValidations count="1"><dataValidation type="whole" allowBlank="1" showErrorMessage="1" '
        f'errorTitle="1 to 5" error="Type a whole number from 1 to 5, or leave it blank." sqref="B2:G{last}">'
        "<formula1>1</formula1><formula2>5</formula2></dataValidation></dataValidations>"
    )
    return sheet(rows, [14, 9, 9, 9, 12, 12, 9, 48], last, rule)


def week_sheet():
    last, end = WEEKS + 1, DAYS + 1
    heads = ["Week from", *RATINGS, "Days logged"]
    rows = [row(1, [text(f"{'ABCDEFGH'[i]}1", head, HEAD) for i, head in enumerate(heads)])]
    for i in range(2, last + 1):
        dates = f'Log!$A$2:$A${end},">="&$A{i},Log!$A$2:$A${end},"<"&$A{i}+7'
        start = formula(f"A{i}", "Log!A2" if i == 2 else f"A{i - 1}+7", FIRST + 7 * (i - 2), DATE)
        means = [
            formula(f"{c}{i}", f'IFERROR(AVERAGEIFS(Log!{c}$2:{c}${end},{dates}),"")', "", MEAN) for c in "BCDEFG"
        ]
        first = 2 + 7 * (i - 2)
        logged = "+".join(f"(COUNT(Log!B{d}:G{d})>0)" for d in range(first, min(first + 7, end + 1)))
        rows.append(row(i, [start, *means, formula(f"H{i}", logged, 0, RATE)]))
    return sheet(rows, [14, 9, 9, 9, 12, 12, 9, 13], last)


HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG = "http://schemas.openxmlformats.org/package/2006"
TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml"
PARTS = {
    "[Content_Types].xml": f'{HEADER}<Types xmlns="{PKG}/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    f'<Override PartName="/xl/workbook.xml" ContentType="{TYPE}.sheet.main+xml"/>'
    f'<Override PartName="/xl/styles.xml" ContentType="{TYPE}.styles+xml"/>'
    + "".join(f'<Override PartName="/xl/worksheets/sheet{n}.xml" ContentType="{TYPE}.worksheet+xml"/>' for n in (1, 2))
    + "</Types>",
    "_rels/.rels": f'{HEADER}<Relationships xmlns="{PKG}/relationships">'
    f'<Relationship Id="rId1" Type="{REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml": f'{HEADER}<workbook xmlns="{MAIN}" xmlns:r="{REL}"><sheets>'
    '<sheet name="Log" sheetId="1" r:id="rId1"/><sheet name="Weeks" sheetId="2" r:id="rId2"/></sheets>'
    '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>',
    "xl/_rels/workbook.xml.rels": f'{HEADER}<Relationships xmlns="{PKG}/relationships">'
    + "".join(f'<Relationship Id="rId{n}" Type="{REL}/worksheet" Target="worksheets/sheet{n}.xml"/>' for n in (1, 2))
    + f'<Relationship Id="rId3" Type="{REL}/styles" Target="styles.xml"/></Relationships>',
    "xl/styles.xml": f'{HEADER}<styleSheet xmlns="{MAIN}">'
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="mmm d, yyyy"/></numFmts>'
    '<fonts count="2"><font><sz val="11"/><name val="Arial"/></font>'
    '<font><b/><sz val="11"/><name val="Arial"/></font></fonts>'
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF6EBD9"/></patternFill></fill></fills>'
    '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="6"><xf/>'
    '<xf fontId="1" fillId="2" applyFont="1" applyFill="1"/>'
    '<xf numFmtId="164" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf>'
    '<xf applyAlignment="1"><alignment horizontal="center"/></xf>'
    '<xf applyAlignment="1"><alignment wrapText="1"/></xf>'
    '<xf numFmtId="2" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="center"/></xf>'
    "</cellXfs></styleSheet>",
    "xl/worksheets/sheet1.xml": log_sheet(),
    "xl/worksheets/sheet2.xml": week_sheet(),
}

target = pathlib.Path(__file__).resolve().parent.parent / "src/assets/mood-tracker-template.xlsx"
with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as book:
    for name, body in PARTS.items():
        book.writestr(zipfile.ZipInfo(name, (2026, 12, 24, 0, 0, 0)), body, zipfile.ZIP_DEFLATED)
print(target, target.stat().st_size, "bytes")
