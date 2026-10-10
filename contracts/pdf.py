from html import escape
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def _text(value):
    return escape(str(value or "")).replace("\n", "<br/>")


def generate_contract_pdf(contract):
    """Generate a downloadable contract PDF without writing to disk."""
    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=20 * mm,
        leftMargin=20 * mm,
        topMargin=20 * mm,
        bottomMargin=20 * mm,
        title=f"Contract {contract.contract_number}",
        author="HR Portal",
    )

    styles = getSampleStyleSheet()
    body = ParagraphStyle(
        "ContractBody",
        parent=styles["BodyText"],
        leading=14,
    )
    heading = ParagraphStyle(
        "ContractSection",
        parent=styles["Heading2"],
        spaceBefore=12,
        spaceAfter=6,
    )

    story = [
        Paragraph("CONTRACT AGREEMENT", styles["Title"]),
        Spacer(1, 8 * mm),
        Paragraph(f"Contract Number: {_text(contract.contract_number)}", body),
        Paragraph(f"Title: {_text(contract.title)}", body),
        Spacer(1, 4 * mm),
        Paragraph("PARTIES", heading),
        Paragraph("<b>Client:</b> " + _text(contract.client.name), body),
    ]

    if contract.client.company:
        story.append(
            Paragraph("<b>Company:</b> " + _text(contract.client.company), body)
        )

    if contract.client.email:
        story.append(
            Paragraph("<b>Email:</b> " + _text(contract.client.email), body)
        )

    if contract.client.address:
        story.append(
            Paragraph("<b>Address:</b> " + _text(contract.client.address), body)
        )

    details = [
        ["Status", dict(contract.Status.choices).get(contract.status, contract.status)],
        ["Start date", str(contract.start_date)],
        ["End date", str(contract.end_date or "Not specified")],
        ["Contract value", f"INR {contract.value:,.2f}"],
    ]

    if contract.project:
        details.append(["Project", contract.project.name])

    if contract.proposal:
        details.append(["Proposal", contract.proposal.proposal_number])

    table = Table(
        [
            [
                Paragraph(f"<b>{_text(label)}</b>", body),
                Paragraph(_text(value), body),
            ]
            for label, value in details
        ],
        colWidths=[45 * mm, 115 * mm],
    )
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f1f5f9")),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]))

    story.extend([
        Spacer(1, 5 * mm),
        Paragraph("CONTRACT DETAILS", heading),
        table,
    ])

    if contract.terms:
        story.extend([
            Paragraph("TERMS AND CONDITIONS", heading),
            Paragraph(_text(contract.terms), body),
        ])

    if contract.notes:
        story.extend([
            Paragraph("NOTES", heading),
            Paragraph(_text(contract.notes), body),
        ])

    story.extend([
        Spacer(1, 12 * mm),
        Paragraph("SIGNATURES", heading),
        Spacer(1, 12 * mm),
        Table(
            [
                ["For the Client", "For the Service Provider"],
                ["", ""],
                ["Name: ____________________", "Name: ____________________"],
                ["Signature: ________________", "Signature: ________________"],
                ["Date: ____________________", "Date: ____________________"],
            ],
            colWidths=[80 * mm, 80 * mm],
            rowHeights=[8 * mm, 15 * mm, 8 * mm, 8 * mm, 8 * mm],
        ),
    ])

    document.build(story)
    return buffer.getvalue()
