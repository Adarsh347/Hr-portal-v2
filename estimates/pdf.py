from html import escape
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


def _text(value):
    return escape(str(value or "")).replace("\n", "<br/>")


def _currency(value):
    return f"INR {value:,.2f}"


def _page_footer(canvas, document):
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.HexColor("#64748b"))
    canvas.drawRightString(
        A4[0] - 18 * mm,
        10 * mm,
        f"Page {document.page}",
    )
    canvas.restoreState()


def generate_estimate_pdf(estimate):
    """Render an Estimate into an in-memory PDF using Platypus."""
    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        pageCompression=0,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title=f"Estimate {estimate.estimate_number}",
        author="HR Portal",
    )

    base_styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "EstimateTitle",
        parent=base_styles["Title"],
        alignment=TA_LEFT,
        textColor=colors.HexColor("#0f172a"),
        spaceAfter=8,
    )
    heading_style = ParagraphStyle(
        "EstimateHeading",
        parent=base_styles["Heading2"],
        textColor=colors.HexColor("#1e293b"),
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "EstimateBody",
        parent=base_styles["BodyText"],
        leading=14,
        spaceAfter=3,
        wordWrap="CJK",
    )
    table_body_style = ParagraphStyle(
        "EstimateTableBody",
        parent=body_style,
        fontSize=8.5,
        leading=11,
        spaceAfter=0,
    )
    table_right_style = ParagraphStyle(
        "EstimateTableRight",
        parent=table_body_style,
        alignment=TA_RIGHT,
    )
    table_header_style = ParagraphStyle(
        "EstimateTableHeader",
        parent=table_body_style,
        textColor=colors.white,
        fontName="Helvetica-Bold",
    )

    story = [Paragraph(f"Estimate {_text(estimate.estimate_number)}", title_style)]
    status_label = dict(estimate.Status.choices).get(
        estimate.status,
        estimate.status,
    )

    metadata = [
        [Paragraph("Issue date", body_style), Paragraph(_text(estimate.issue_date), body_style)],
        [Paragraph("Status", body_style), Paragraph(_text(status_label), body_style)],
    ]
    if estimate.expiry_date:
        metadata.append(
            [Paragraph("Expiry date", body_style), Paragraph(_text(estimate.expiry_date), body_style)]
        )
    metadata_table = Table(metadata, colWidths=[35 * mm, 130 * mm], hAlign="LEFT")
    metadata_table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TEXTCOLOR", (0, 0), (0, -1), colors.HexColor("#475569")),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ]
        )
    )
    story.extend([metadata_table, Spacer(1, 8)])

    story.append(Paragraph("Client", heading_style))
    client = estimate.client
    story.append(Paragraph(_text(client.name), body_style))
    if client.company:
        story.append(Paragraph(_text(client.company), body_style))
    for label, value in (
        ("Email", client.email),
        ("Phone", client.phone),
        ("Address", client.address),
    ):
        if value:
            story.append(Paragraph(f"{label}: {_text(value)}", body_style))

    if estimate.project:
        project = estimate.project
        story.append(Paragraph("Project", heading_style))
        story.append(
            Paragraph(
                f"{_text(project.name)} ({_text(project.code)})",
                body_style,
            )
        )

    story.append(Paragraph("Line items", heading_style))
    rows = [[
        Paragraph("Description", table_header_style),
        Paragraph("Quantity", table_header_style),
        Paragraph("Unit price", table_header_style),
        Paragraph("Amount", table_header_style),
    ]]
    for item in estimate.items.all():
        rows.append(
            [
                Paragraph(_text(item.description), table_body_style),
                Paragraph(_text(item.quantity), table_right_style),
                Paragraph(_text(_currency(item.unit_price)), table_right_style),
                Paragraph(_text(_currency(item.amount)), table_right_style),
            ]
        )

    items_table = Table(
        rows,
        colWidths=[72 * mm, 20 * mm, 40 * mm, 40 * mm],
        repeatRows=1,
        hAlign="LEFT",
    )
    items_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#334155")),
                ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#cbd5e1")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
            ]
        )
    )
    story.append(items_table)

    totals = [
        ["Subtotal", _currency(estimate.subtotal)],
        ["Discount", _currency(estimate.discount)],
        ["Tax", _currency(estimate.tax)],
        ["Total", _currency(estimate.total)],
    ]
    totals_table = Table(
        totals,
        colWidths=[42 * mm, 48 * mm],
        hAlign="RIGHT",
    )
    totals_table.setStyle(
        TableStyle(
            [
                ("ALIGN", (1, 0), (1, -1), "RIGHT"),
                ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
                ("LINEABOVE", (0, -1), (-1, -1), 0.8, colors.HexColor("#334155")),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.extend([Spacer(1, 8), totals_table])

    if estimate.notes:
        story.append(Paragraph("Notes", heading_style))
        story.append(Paragraph(_text(estimate.notes), body_style))

    if estimate.terms:
        story.append(Paragraph("Terms", heading_style))
        story.append(Paragraph(_text(estimate.terms), body_style))

    document.build(
        story,
        onFirstPage=_page_footer,
        onLaterPages=_page_footer,
    )
    buffer.seek(0)
    return buffer
