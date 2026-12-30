"""Export the two remarks sheets to a local, file://-compatible JavaScript file.

Usage: python tools/import_remarks.py path/to/Произвольные_замечания.xlsx
Requires openpyxl. The source workbook is opened read-only.
"""
import argparse
import json
from pathlib import Path

from openpyxl import load_workbook


def read_sheet(sheet, proposed):
    rows = iter(sheet.values)
    for row in rows:
        if "Конструктив" in row and ("Формулировка с нормой" if proposed else "Замечание с нормой") in row:
            break
    else:
        raise ValueError(f"Не найдена строка заголовков: {sheet.title}")
    columns = {value: i for i, value in enumerate(row) if value is not None}
    fields = ("Код", "Конструктив", "Формулировка с нормой", "Условия применения", "Норма") if proposed else (
        "№", "Конструктив", "Замечание с нормой", "Уточнение", "Текст нормы")
    result = []
    for row in rows:
        def value(field):
            i = columns[field]
            return str(row[i]).strip() if i < len(row) and row[i] is not None else ""

        ident, group, text, note, norm = map(value, fields)
        if not any((ident, group, text, note, norm)):
            continue
        if not all((ident, group, text)):
            raise ValueError(f"Неполная строка в {sheet.title}: {ident!r}")
        # Some source rows carry the reference in a separate column.
        if norm and norm.casefold() not in text.casefold():
            text = f"{text} ({norm})"
        result.append(dict(id=ident, group=group, text=text, note=note, proposed=proposed))
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("workbook", type=Path)
    args = parser.parse_args()
    book = load_workbook(args.workbook, read_only=True, data_only=True)
    try:
        proposal = next((name for name in ("К внедрению", "К добавлению") if name in book.sheetnames), None)
        if not proposal:
            raise ValueError("Нет листа «К внедрению» или «К добавлению»")
        records = read_sheet(book["Произвольные замечания"], False)
        records += read_sheet(book[proposal], True)
    finally:
        book.close()
    keys = [(r["proposed"], r["id"]) for r in records]
    if len(set(keys)) != len(keys):
        raise ValueError("Повторяющиеся номера замечаний")
    target = Path(__file__).resolve().parents[1] / "assets" / "remarks-data.js"
    payload = json.dumps(records, ensure_ascii=False, indent=2)
    target.write_text("window.SSK_REMARKS = " + payload + ";\n", encoding="utf-8")
    print(f"Экспортировано: {len(records)} → {target}")


if __name__ == "__main__":
    main()
