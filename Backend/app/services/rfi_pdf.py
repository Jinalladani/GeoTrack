"""
Official Request for Inspection (RFI) PDF Generator Engine
Integrated into Flask Backend Service.
Format No. GOMA/GMRC/RFI-01 — Exact 1:1 match to REQUEST FOR INSPECTION (RFI FORMAT).pdf
"""

from __future__ import annotations

import html
import re
import os
from io import BytesIO

try:
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.pdfgen import canvas
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.platypus import Paragraph
    HAS_REPORTLAB = True
    COLOR_BORDER = colors.HexColor("#1A1A1A")
    COLOR_HEADER_BG = colors.HexColor("#F2F4F7")
except ImportError:
    HAS_REPORTLAB = False
    A4 = (595.27, 841.89)
    colors = None
    canvas = None
    getSampleStyleSheet = None
    ParagraphStyle = None
    Paragraph = None
    COLOR_BORDER = "#1A1A1A"
    COLOR_HEADER_BG = "#F2F4F7"

PAGE_WIDTH, PAGE_HEIGHT = 595.27, 841.89  # A4 pt
MARGIN_LEFT = 36.0
MARGIN_RIGHT = 36.0
MARGIN_TOP = 28.0
MARGIN_BOTTOM = 22.0

PRINTABLE_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT   # 523.27 pt
PRINTABLE_HEIGHT = PAGE_HEIGHT - MARGIN_TOP - MARGIN_BOTTOM # 791.89 pt


def find_logo(filename: str) -> str:
    candidates = [
        os.path.join(os.path.dirname(__file__), filename),
        os.path.join(os.path.dirname(__file__), "..", "..", "static", "logos", filename),
        os.path.join(os.getcwd(), "static", "logos", filename),
    ]
    for p in candidates:
        if os.path.exists(p):
            return p
    return ""


class RFIPDFGenerator:
    def __init__(self, data: dict):
        self.data = data
        self.borehole_id = str(data.get("borehole_id", "BH-13")).strip()

        digits = re.findall(r'\d+', self.borehole_id)
        if digits:
            num = int(digits[0])
            self.rfi_num_str = f"{num:03d}"
            self.bh_clean_num = str(num)
        else:
            self.rfi_num_str = "013"
            self.bh_clean_num = "13"

    def generate_pdf(self) -> bytes:
        if not HAS_REPORTLAB:
            raise RuntimeError("The 'reportlab' package is not installed in your backend environment. Please run: pip install reportlab")
        buffer = BytesIO()
        c = canvas.Canvas(buffer, pagesize=A4)
        c.setTitle(f"RFI-GI-{self.rfi_num_str} - {self.borehole_id}")
        c.setAuthor(str(self.data.get("investigation_agency") or "GeoTrack Engineering Platform"))

        # Page 1
        self._render_page_1(c)
        c.showPage()

        # Page 2
        self._render_page_2(c)
        c.showPage()

        c.save()
        buffer.seek(0)
        return buffer.getvalue()

    def _draw_checkbox(self, c: canvas.Canvas, x: float, y: float, size: float = 8.5):
        c.saveState()
        c.setStrokeColor(COLOR_BORDER)
        c.setLineWidth(0.75)
        c.rect(x, y, size, size, fill=0, stroke=1)
        c.restoreState()

    def _render_page_1(self, c: canvas.Canvas):
        box_x = MARGIN_LEFT
        box_y = MARGIN_BOTTOM
        box_w = PRINTABLE_WIDTH
        top_y = PAGE_HEIGHT - MARGIN_TOP  # 813.89

        # 1. Top Logos & Title (aligned like reference PDF)
        gmrc_logo = find_logo("gmrc-logo.png")
        if gmrc_logo and os.path.exists(gmrc_logo):
            try:
                c.drawImage(gmrc_logo, box_x + 12, top_y - 42, width=38, height=40, preserveAspectRatio=True, mask='auto')
            except Exception:
                pass

        agency_logo = self.data.get("company_logo_path") or ""
        if not (agency_logo and os.path.exists(agency_logo)):
            agency_logo = find_logo("GOMA EC LOGO.png")
        if agency_logo and os.path.exists(agency_logo):
            try:
                c.drawImage(agency_logo, box_x + box_w - 118, top_y - 38, width=112, height=34, preserveAspectRatio=True, mask='auto')
            except Exception:
                pass

        c.setFont("Helvetica-Bold", 13.5)
        c.setFillColor(colors.black)
        c.drawCentredString(box_x + box_w / 2.0, top_y - 36, "REQUEST FOR INSPECTION (RFI)")

        y = top_y - 48.0

        # 2. Project Metadata Table (exact proportions: col1 ~23% = 120pt, col2 = 403.27pt; 10pt text)
        styles = getSampleStyleSheet()
        style_meta = ParagraphStyle(
            'RFIMeta',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=10.0,
            leading=12.5,
            textColor=colors.black
        )
        style_intro = ParagraphStyle(
            'RFIIntro',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=10.5,
            leading=13.5,
            textColor=colors.black
        )

        col_split = 121.0
        c.setStrokeColor(COLOR_BORDER)
        c.setLineWidth(0.75)

        # Row 1: Name of Work
        p_proj = Paragraph(html.escape(str(self.data.get("name_of_work", "") or "")), style_meta)
        _, ph = p_proj.wrap(box_w - col_split - 12.0, 140)
        row1_h = max(ph + 12.0, 38.0)

        c.rect(box_x, y - row1_h, box_w, row1_h, fill=0, stroke=1)
        c.line(box_x + col_split, y, box_x + col_split, y - row1_h)
        c.setFont("Helvetica-Bold", 10.0)
        c.drawString(box_x + 6, y - (row1_h / 2.0) - 3.5, "Name of Work:")
        p_proj.drawOn(c, box_x + col_split + 6, y - ph - ((row1_h - ph) / 2.0))
        y -= row1_h

        # Row 2: LOI No.
        row2_h = 22.0
        c.rect(box_x, y - row2_h, box_w, row2_h, fill=0, stroke=1)
        c.line(box_x + col_split, y, box_x + col_split, y - row2_h)
        c.setFont("Helvetica-Bold", 10.0)
        c.drawString(box_x + 6, y - 14.5, "LOI No.:")
        c.setFont("Helvetica", 10.0)
        c.drawString(box_x + col_split + 6, y - 14.5, str(self.data.get("loi_no", "") or ""))
        y -= row2_h

        # Row 3: Stretch
        p_str = Paragraph(html.escape(str(self.data.get("stretch", "") or "")), style_meta)
        _, ph = p_str.wrap(box_w - col_split - 12.0, 60)
        row3_h = max(ph + 10.0, 22.0)
        c.rect(box_x, y - row3_h, box_w, row3_h, fill=0, stroke=1)
        c.line(box_x + col_split, y, box_x + col_split, y - row3_h)
        c.setFont("Helvetica-Bold", 10.0)
        c.drawString(box_x + 6, y - (row3_h / 2.0) - 3.5, "Stretch:")
        p_str.drawOn(c, box_x + col_split + 6, y - ph - ((row3_h - ph) / 2.0))
        y -= row3_h

        # Row 4: Client
        row4_h = 22.0
        c.rect(box_x, y - row4_h, box_w, row4_h, fill=0, stroke=1)
        c.line(box_x + col_split, y, box_x + col_split, y - row4_h)
        c.setFont("Helvetica-Bold", 10.0)
        c.drawString(box_x + 6, y - 14.5, "Client:")
        c.setFont("Helvetica", 10.0)
        c.drawString(box_x + col_split + 6, y - 14.5, str(self.data.get("client_name", "") or "Client Organization"))
        y -= row4_h

        # Row 5: Investigation Agency
        row5_h = 22.0
        c.rect(box_x, y - row5_h, box_w, row5_h, fill=0, stroke=1)
        c.line(box_x + col_split, y, box_x + col_split, y - row5_h)
        c.setFont("Helvetica-Bold", 10.0)
        c.drawString(box_x + 6, y - 14.5, "Investigation Agency:")
        c.setFont("Helvetica", 10.0)
        c.drawString(box_x + col_split + 6, y - 14.5, str(self.data.get("investigation_agency", "") or "GeoTrack Engineering Platform"))
        y -= (row5_h + 15.0)

        # 3. Section 1: RFI DETAILS (exact alignment & 10.5-11pt regular labels, no underline)
        c.setFont("Helvetica-Bold", 11.0)
        c.drawString(box_x + 6, y, "1.  RFI DETAILS")
        y -= 18.0

        val_x = box_x + 172.0
        c.setFont("Helvetica-Bold", 10.5)
        c.drawString(box_x + 6, y, "RFI Details")
        c.drawString(val_x, y, "Details")
        y -= 16.5

        proposed_depth = float(self.data.get("proposed_depth") or self.data.get("total_depth") or 15.0)
        coords_val = str(self.data.get("coordinates") or "").strip() or "Latitude_____________________  Longitude_____________________"

        rfi_fields = [
            ("RFI No.", f"RFI-GI-{self.rfi_num_str}"),
            ("Date", str(self.data.get("rfi_date", "") or "04-02-2025")),
            ("Borehole ID", f"BH-{self.bh_clean_num}"),
            ("Location / Chainage", str(self.data.get("location", "") or "")),
            ("Structure / Location", str(self.data.get("structure_location", "") or "Pier Location / Viaduct Alignment")),
            ("Borehole Coordinates", coords_val),
            ("Proposed Borehole Depth", f"{proposed_depth:.2f} m"),
            ("Proposed Inspection Date/Time", str(self.data.get("inspection_date_time", "") or "07-02-2025 (10:00 AM)")),
        ]

        for label, val in rfi_fields:
            c.setFont("Helvetica", 10.5)
            c.drawString(box_x + 6, y, label)
            c.drawString(val_x, y, val)
            y -= 16.0

        y -= 6.0

        # 4. Section 2: REQUEST FOR INSPECTION
        c.setFont("Helvetica-Bold", 11.0)
        c.drawString(box_x + 6, y, "2.  REQUEST FOR INSPECTION")
        y -= 8.0

        p_req = Paragraph(
            "We hereby request the <b>Client/Consultant/PMC</b> to inspect and witness the following activities related to the geotechnical investigation borehole:",
            style_intro
        )
        _, ph = p_req.wrap(box_w - 12, 40)
        p_req.drawOn(c, box_x + 6, y - ph)
        y -= (ph + 12.0)

        # Activity Table (only horizontal borders, Sr. No. & checkboxes centered like reference PDF)
        col1_w = 48.0
        col3_w = 143.0
        col1_cx = box_x + col1_w / 2.0
        col2_x = box_x + col1_w + 6.0
        col3_cx = box_x + box_w - (col3_w / 2.0)

        hdr_h = 20.0
        c.setStrokeColor(COLOR_BORDER)
        c.setLineWidth(0.75)
        c.line(box_x, y, box_x + box_w, y)
        c.setFont("Helvetica-Bold", 10.5)
        c.drawCentredString(col1_cx, y - 13.5, "Sr. No.")
        c.drawString(col2_x, y - 13.5, "Activity")
        c.drawCentredString(col3_cx, y - 13.5, "Inspection / Witness")
        y -= hdr_h
        c.line(box_x, y, box_x + box_w, y)

        activities = [
            "Verification of borehole location and coordinates",
            "Drilling rig positioning and setup",
            "Borehole drilling",
            "Standard Penetration Test (SPT)",
            "Collection of disturbed soil samples",
            "Collection of undisturbed samples (UDS)",
            "Rock coring, if rock is encountered",
            "Core Recovery / RQD measurement",
            "Groundwater level observation",
            "In-situ testing, if applicable",
            "Verification of final borehole depth",
            "Borehole termination",
            "Borehole backfilling / grouting"
        ]

        row_h = 18.5
        c.setLineWidth(0.5)
        for idx, act in enumerate(activities, 1):
            text_y = y - 13.0
            c.setFont("Helvetica-Bold", 10.0)
            c.drawCentredString(col1_cx, text_y, str(idx))
            c.setFont("Helvetica", 10.0)
            c.drawString(col2_x, text_y, act)

            self._draw_checkbox(c, col3_cx - 4.25, y - 13.5, size=8.5)

            y -= row_h
            c.setStrokeColor(COLOR_BORDER)
            c.line(box_x, y, box_x + box_w, y)

        # Footer Strip
        self._render_rfi_footer(c, box_x, box_y, box_w, 1, 2)

    def _render_page_2(self, c: canvas.Canvas):
        box_x = MARGIN_LEFT
        box_y = MARGIN_BOTTOM
        box_w = PRINTABLE_WIDTH
        y = PAGE_HEIGHT - MARGIN_TOP - 8.0  # 805.89

        # Section 3: BOREHOLE INVESTIGATION DETAILS (no header underline, 10.5pt regular rows)
        c.setFont("Helvetica-Bold", 11.0)
        c.drawString(box_x + 6, y, "3.  BOREHOLE INVESTIGATION DETAILS")
        y -= 18.0

        val_x = box_x + 244.0
        c.setFont("Helvetica-Bold", 10.5)
        c.drawString(box_x + 6, y, "Particular")
        c.drawString(val_x, y, "Proposed / Required")
        y -= 15.5

        proposed_depth = float(self.data.get("proposed_depth") or self.data.get("total_depth") or 15.0)
        particulars = [
            ("Borehole ID", f"BH-{self.bh_clean_num}"),
            ("Location / Chainage", str(self.data.get("location", "") or "")),
            ("Proposed Depth", f"{proposed_depth:.2f} m"),
            ("Drilling Method", str(self.data.get("drilling_method", "") or "Rotary Wash / Core")),
            ("Borehole Diameter", str(self.data.get("borehole_dia", "") or "101 mm")),
            ("SPT Frequency", "As per approved specification"),
            ("UDS Frequency", "As per approved specification"),
            ("Groundwater Observation", "Yes / No"),
            ("Rock Coring", "If encountered"),
            ("Termination Criteria", "As per approved specification"),
        ]

        for label, val in particulars:
            c.setFont("Helvetica", 10.5)
            c.drawString(box_x + 6, y, label)
            c.drawString(val_x, y, val)
            y -= 14.5

        y -= 6.0

        # Section 4: DOCUMENTS / RECORDS
        c.setFont("Helvetica-Bold", 11.0)
        c.drawString(box_x + 6, y, "4.  DOCUMENTS / RECORDS")
        y -= 16.0
        c.setFont("Helvetica", 10.5)
        c.drawString(box_x + 6, y, "The following records shall be maintained during the investigation:")
        y -= 16.0

        doc_records = [
            "Borehole Drilling Log",
            "SPT Record",
            "Soil Sample Register",
            "UDS Register",
            "Rock Core Log",
            "Core Recovery & RQD Record",
            "Groundwater Observation Record",
            "Borehole Photographs",
            "Sample Photographs",
            "Daily Drilling Report",
            "Final Borehole Log"
        ]

        doc_chk_x = box_x + 226.0
        for doc in doc_records:
            c.setFont("Helvetica", 10.5)
            c.drawString(box_x + 6, y, doc)
            self._draw_checkbox(c, doc_chk_x, y - 0.5, size=8.5)
            y -= 14.0

        y -= 5.0

        # Section 5: INSPECTION RESULT (no underline, Tick centered above checkboxes)
        c.setFont("Helvetica-Bold", 11.0)
        c.drawString(box_x + 6, y, "5.  INSPECTION RESULT")
        y -= 16.0

        tick_cx = box_x + 236.0
        c.setFont("Helvetica-Bold", 10.5)
        c.drawString(box_x + 6, y, "Status")
        c.drawCentredString(tick_cx, y, "Tick")
        y -= 14.5

        statuses = ["Accepted", "Accepted with Comments", "Re-inspection Required", "Not Accepted"]
        for st_name in statuses:
            c.setFont("Helvetica", 10.5)
            c.drawString(box_x + 6, y, st_name)
            self._draw_checkbox(c, tick_cx - 4.25, y - 0.5, size=8.5)
            y -= 14.0

        y -= 6.0

        # Section 6: CONSULTANT / CLIENT COMMENTS
        c.setFont("Helvetica-Bold", 11.0)
        c.drawString(box_x + 6, y, "6.  CONSULTANT / CLIENT COMMENTS:")
        y -= 20.0

        for _ in range(4):
            c.setStrokeColor(COLOR_BORDER)
            c.setLineWidth(0.7)
            c.line(box_x + 6, y, box_x + box_w - 6, y)
            y -= 15.5

        y -= 8.0

        # Section 7: SIGNATURE
        c.setFont("Helvetica-Bold", 11.0)
        c.drawString(box_x + 6, y, "7.  SIGNATURE")
        y -= 18.0

        sig_left_x = box_x + 6.0
        sig_mid_x = box_x + box_w * 0.50 + 4.0
        col_half_w = box_w * 0.50

        c.setFont("Helvetica-Bold", 10.5)
        c.drawCentredString(box_x + col_half_w * 0.5, y, "Prepared By")
        c.drawCentredString(box_x + col_half_w * 1.5, y, "Inspected / Witnessed By")
        y -= 15.5

        c.setFont("Helvetica-Bold", 10.5)
        c.drawString(sig_left_x, y, "Investigation Agency")
        c.drawString(sig_mid_x, y, "Consultant / PMC / Client")
        y -= 16.0

        prep_by = str(self.data.get("rfi_prepared_by", "") or "Mr. Urvish Bhoi").strip()
        prep_desig = str(self.data.get("rfi_designation", "") or "Senior Engineer").strip()
        rfi_dt = str(self.data.get("rfi_date", "") or "04-02-2025").strip()

        c.setFont("Helvetica", 10.5)
        c.drawString(sig_left_x, y, f"Name:   {prep_by}")
        c.drawString(sig_mid_x, y, "Name: ____________________________________")
        y -= 16.0

        c.drawString(sig_left_x, y, f"Designation: {prep_desig}")
        c.drawString(sig_mid_x, y, "Designation: _______________________________")
        y -= 16.0

        c.drawString(sig_left_x, y, "Signature: __________________________________")
        c.drawString(sig_mid_x, y, "Signature: _________________________________")
        y -= 16.0

        c.drawString(sig_left_x, y, f"Date: {rfi_dt}")
        c.drawString(sig_mid_x, y, "Date: _____________________________________")
        y -= 20.0

        # RFI Status checkboxes
        c.setFont("Helvetica-Bold", 10.5)
        c.drawString(sig_left_x, y, "RFI Status:")

        c.setFont("Helvetica", 10.5)
        self._draw_checkbox(c, box_x + 92, y - 0.5, size=8.5)
        c.drawString(box_x + 104, y, "Closed")

        self._draw_checkbox(c, box_x + 170, y - 0.5, size=8.5)
        c.drawString(box_x + 182, y, "Open")

        self._draw_checkbox(c, box_x + 240, y - 0.5, size=8.5)
        c.drawString(box_x + 252, y, "Closed with Comments")

        # Footer Strip
        self._render_rfi_footer(c, box_x, box_y, box_w, 2, 2)

    def _render_rfi_footer(self, c: canvas.Canvas, box_x: float, box_y: float, box_w: float, page_num: int, total_pages: int):
        # 2-row boxed footer matching REQUEST FOR INSPECTION (RFI FORMAT).pdf
        footer_h = 26.0
        row_mid_y = box_y + footer_h / 2.0
        col1_x = box_x + box_w * 0.47
        col2_x = col1_x + box_w * 0.35

        c.setStrokeColor(COLOR_BORDER)
        c.setLineWidth(0.75)
        c.rect(box_x, box_y, box_w, footer_h, fill=0, stroke=1)
        c.line(box_x, row_mid_y, box_x + box_w, row_mid_y)
        c.line(col1_x, box_y, col1_x, box_y + footer_h)
        c.line(col2_x, box_y, col2_x, box_y + footer_h)

        c1_cx = (box_x + col1_x) / 2.0
        c2_cx = (col1_x + col2_x) / 2.0
        c3_cx = (col2_x + box_x + box_w) / 2.0

        # Row 1
        c.setFillColor(colors.black)
        c.setFont("Helvetica", 7.8)
        c.drawCentredString(c1_cx, row_mid_y + 3.8, "DOCUMENT TITLE")
        c.drawCentredString(c2_cx, row_mid_y + 3.8, "Format No.")
        c.drawCentredString(c3_cx, row_mid_y + 3.8, "REV. No. 00")

        # Row 2: bold "Request for Inspection" + regular " (Geotechnical Investigation -Borehole)"
        bold_part = "Request for Inspection"
        reg_part = " (Geotechnical Investigation -Borehole)"
        w_bold = c.stringWidth(bold_part, "Helvetica-Bold", 7.5)
        w_reg = c.stringWidth(reg_part, "Helvetica", 7.5)
        start_x = c1_cx - (w_bold + w_reg) / 2.0
        c.setFont("Helvetica-Bold", 7.5)
        c.drawString(start_x, box_y + 3.8, bold_part)
        c.setFont("Helvetica", 7.5)
        c.drawString(start_x + w_bold, box_y + 3.8, reg_part)

        c.setFont("Helvetica", 7.8)
        co_code = str(self.data.get("company_code") or "").strip().upper()
        fmt_no = f"{co_code}/RFI-01" if co_code else "GEO/RFI-01"
        c.drawCentredString(c2_cx, box_y + 3.8, fmt_no)
        c.drawCentredString(c3_cx, box_y + 3.8, f"PAGE: {page_num} of {total_pages}")
