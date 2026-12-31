"""Searchable, paginated material lists for archiving in Paperless."""
from __future__ import annotations

from datetime import date, datetime
from io import BytesIO
from pathlib import Path
from threading import Lock
from xml.sax.saxutils import escape
from zoneinfo import ZoneInfo
import re

import reportlab
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, KeepTogether

_FONT_LOCK = Lock()


def _fonts():
    with _FONT_LOCK:
        if "Materialkosten" not in pdfmetrics.getRegisteredFontNames():
            fonts = Path(reportlab.__file__).parent / "fonts"
            pdfmetrics.registerFont(TTFont("Materialkosten", str(fonts / "Vera.ttf")))
            pdfmetrics.registerFont(TTFont("MaterialkostenBold", str(fonts / "VeraBd.ttf")))
            pdfmetrics.registerFontFamily("Materialkosten", normal="Materialkosten", bold="MaterialkostenBold")


def pdf_filename(project):
    number = project.get("order_number") or project["id"]
    safe = re.sub(r"[^A-Za-z0-9_-]+", "_", str(number))[:80] or "Auftrag"
    return f"Materialliste_{safe}.pdf"


def _date(value):
    try:
        return date.fromisoformat(str(value)[:10]).strftime("%d.%m.%Y")
    except (ValueError, TypeError):
        return "Nicht angegeben"


def _money(value):
    return f"{float(value):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".") + " €"


def _booking(item, time_zone):
    if item.get("booked_at"):
        try:
            stamp = datetime.fromisoformat(item["booked_at"])
            if stamp.tzinfo is not None:
                return "Gebucht: " + stamp.astimezone(ZoneInfo(time_zone)).strftime("%d.%m.%Y %H:%M")
        except (ValueError, TypeError, KeyError):
            pass
    if item.get("date"):
        return "Gebucht: " + _date(item["date"]) + " (ohne Uhrzeit)"
    return "Buchungsdatum nicht gespeichert"


def build_material_pdf(project, items, totals, time_zone="Europe/Vienna"):
    """Run in an executor with a detached data snapshot; never modify storage."""
    _fonts()
    output = BytesIO()
    number = project.get("order_number") or project["id"]
    title = f"Materialliste {number} - {project.get('name', '')}"
    document = SimpleDocTemplate(
        output, pagesize=A4, rightMargin=18*mm, leftMargin=18*mm,
        topMargin=18*mm, bottomMargin=20*mm,
        title=title, author="Materialkosten", subject="Materialliste zum Auftrag",
    )
    normal = ParagraphStyle("Body", fontName="Materialkosten", fontSize=9, leading=13, spaceAfter=5)
    small = ParagraphStyle("Small", parent=normal, fontSize=7.5, leading=10, textColor=colors.HexColor("#526174"))
    heading = ParagraphStyle("Title", parent=normal, fontName="MaterialkostenBold", fontSize=20, leading=25, spaceAfter=10)
    bold = ParagraphStyle("Bold", parent=normal, fontName="MaterialkostenBold")
    right = ParagraphStyle("Right", parent=normal, alignment=TA_RIGHT)

    def text(value, style=normal):
        # XML-escape all user content and remove control chars invalid in a PDF paragraph.
        cleaned = "".join(c for c in str(value or "") if ord(c) >= 32 or c in "\n\t")
        return Paragraph(escape(cleaned).replace("\n", "<br/>"), style)

    statuses = {"offen":"Offen", "in_bearbeitung":"In Bearbeitung", "abgeschlossen":"Abgeschlossen"}
    story = [text("Materialliste", heading), text(f"Auftrag {number}", bold), text(project.get("name", "")),
             text("Kunde: " + (project.get("customer") or "Nicht angegeben")),
             text("Status: " + statuses.get(project.get("status"), str(project.get("status", "Offen")))),
             Spacer(1, 4*mm)]
    rows = [[text(h, bold) for h in ("#", "Material / Buchung", "Menge", "Einzelpreis", "Summe")]]
    for index, item in enumerate(items, 1):
        description = [text(item.get("material", ""), bold), text(_booking(item, time_zone), small)]
        if item.get("note"):
            description.append(text(item["note"], small))
        quantity = f"{float(item['quantity']):g}".replace(".", ",") + " " + str(item.get("unit", ""))
        rows.append([text(index, small), description, text(quantity, right),
                     text(_money(item["unit_price"]), right),
                     text(_money(float(item["quantity"])*float(item["unit_price"])), right)])
    if items:
        table = Table(rows, colWidths=[8*mm, 77*mm, 25*mm, 32*mm, 32*mm], repeatRows=1, splitInRow=1)
        table.setStyle(TableStyle([
            ("BACKGROUND", (0,0), (-1,0), colors.HexColor("#e9eff5")),
            ("VALIGN", (0,0), (-1,-1), "TOP"),
            ("LINEBELOW", (0,0), (-1,0), 0.6, colors.HexColor("#9aaabd")),
            ("LINEBELOW", (0,1), (-1,-1), 0.3, colors.HexColor("#dbe2ea")),
            ("LEFTPADDING", (0,0), (-1,-1), 4), ("RIGHTPADDING", (0,0), (-1,-1), 4),
            ("TOPPADDING", (0,0), (-1,-1), 7), ("BOTTOMPADDING", (0,0), (-1,-1), 7),
        ]))
        story.append(table)
    else:
        story.append(text("Noch kein Material gebucht."))
    paid = int(project.get("paid_cents", 0)) / 100
    balance = round(paid - totals["total"], 2)
    label = "Guthaben" if balance > 0 else "Offener Betrag" if balance < 0 else "Ausgeglichen"
    summary = [Spacer(1, 6*mm)]
    for label_text, value in [("Material gesamt", totals["material"]), ("Arbeitszeit gesamt (separat)", totals["work"]),
                              ("Auftrag gesamt", totals["total"]), ("Bereits bezahlt", paid), (label, abs(balance))]:
        summary.append(text(label_text + ": " + _money(value), bold if label_text in ("Material gesamt", "Auftrag gesamt") else normal))
    summary += [text("Bezahlt am: " + _date(project.get("payment_date"))),
                text("Zahlungsart: " + (project.get("payment_method") or "Nicht angegeben"))]
    tail = []
    if project.get("note"):
        tail += [Spacer(1, 4*mm), text("Auftragsnotiz", bold), text(project["note"])]
    tail += [Spacer(1, 4*mm), text("Materialaufstellung aus Materialkosten.", small)]
    # Keep short notes with the summary; allow very long notes to flow across pages.
    if len(project.get("note", "")) <= 500:
        story.append(KeepTogether(summary + tail))
    else:
        story += [KeepTogether(summary)] + tail

    def footer(canvas, doc):
        canvas.saveState()
        canvas.setFont("Materialkosten", 8)
        canvas.setFillColor(colors.HexColor("#526174"))
        canvas.drawString(18*mm, 11*mm, "Materialkosten | " + str(number)[:55])
        canvas.drawRightString(A4[0]-18*mm, 11*mm, f"Seite {doc.page}")
        canvas.restoreState()

    document.build(story, onFirstPage=footer, onLaterPages=footer)
    return output.getvalue()
