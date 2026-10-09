from html import escape
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def _text(value):
    return escape(str(value or "")).replace("\n", "<br/>")


def _currency(value):
    return f"INR {value:,.2f}"


def generate_invoice_pdf(invoice):
    """Build a downloadable invoice PDF without writing a file to disk."""
    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title=f"Invoice {invoice.invoice_number}",
        author="HR Portal",
    )
    styles = getSampleStyleSheet()
    body = ParagraphStyle("InvoiceBody", parent=styles["BodyText"], leading=14)
    right = ParagraphStyle("InvoiceRight", parent=body, alignment=TA_RIGHT)
    heading = ParagraphStyle("InvoiceHeading", parent=styles["Heading2"], spaceBefore=10)
    table_body = ParagraphStyle("InvoiceTableBody", parent=body, fontSize=8.5)
    table_header = ParagraphStyle(
        "InvoiceTableHeader", parent=table_body,
        textColor=colors.white, fontName="Helvetica-Bold",
    )
    story = [Paragraph(f"Invoice {_text(invoice.invoice_number)}", styles["Title"])]
    client = invoice.client
    story.extend([
        Paragraph("Bill to", heading),
        Paragraph(_text(client.name), body),
    ])
    if client.company:
        story.append(Paragraph(_text(client.company), body))
    for label, value in (("Email", client.email), ("Phone", client.phone), ("Address", client.address)):
        if value:
            story.append(Paragraph(f"{label}: {_text(value)}", body))
    meta = [[Paragraph("Issue date", body), Paragraph(_text(invoice.issue_date), body)]]
    if invoice.due_date:
        meta.append([Paragraph("Due date", body), Paragraph(_text(invoice.due_date), body)])
    meta.append([
        Paragraph("Status", body),
        Paragraph(_text(dict(invoice.Status.choices).get(invoice.status, invoice.status)), body),
    ])
    if invoice.project:
        meta.append([Paragraph("Project", body), Paragraph(_text(invoice.project.name), body)])
    story.extend([Spacer(1, 8), Table(meta, colWidths=[32 * mm, 130 * mm]), Paragraph("Line items", heading)])

    rows = [[
        Paragraph("Description", table_header),
        Paragraph("Quantity", table_header),
        Paragraph("Unit price", table_header),
        Paragraph("Amount", table_header),
    ]]
    for item in invoice.items.all():
        rows.append([
            Paragraph(_text(item.description), table_body),
            Paragraph(_text(item.quantity), right),
            Paragraph(_text(_currency(item.unit_price)), right),
            Paragraph(_text(_currency(item.amount)), right),
        ])
    items_table = Table(rows, colWidths=[75 * mm, 20 * mm, 38 * mm, 38 * mm], repeatRows=1)
    items_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#334155")),
        ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#cbd5e1")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
    ]))
    story.append(items_table)
    totals = [
        [Paragraph("Subtotal", body), Paragraph(_currency(invoice.subtotal), right)],
        [Paragraph("Discount", body), Paragraph(_currency(invoice.discount), right)],
        [Paragraph("Tax", body), Paragraph(_currency(invoice.tax), right)],
        [Paragraph("Total", body), Paragraph(_currency(invoice.total), right)],
        [Paragraph("Amount paid", body), Paragraph(_currency(invoice.amount_paid), right)],
        [Paragraph("Balance due", body), Paragraph(_currency(max(invoice.total - invoice.amount_paid, 0)), right)],
    ]
    story.extend([Spacer(1, 10), Table(totals, colWidths=[45 * mm, 45 * mm], hAlign="RIGHT")])
    if invoice.notes:
        story.extend([Paragraph("Notes", heading), Paragraph(_text(invoice.notes), body)])
    if invoice.terms:
        story.extend([Paragraph("Terms and conditions", heading), Paragraph(_text(invoice.terms), body)])

    document.build(story)
    return buffer.getvalue()
