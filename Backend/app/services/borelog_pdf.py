"""
Geotechnical Borehole Log PDF Generator Engine
Integrated into Flask Backend Service.
Incorporating GMRC & GOMA Engineering standards.
"""

from __future__ import annotations

import html
import math
import os
import re
from io import BytesIO

try:
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.pdfgen import canvas
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.platypus import Paragraph
    HAS_REPORTLAB = True
    COLOR_BORDER = colors.HexColor("#1A1A1A")
    COLOR_RULER = colors.HexColor("#222222")
    COLOR_WATER = colors.HexColor("#0055B8")
    COLOR_UDS = colors.HexColor("#964B00")
    COLOR_CORE = colors.HexColor("#C8102E")
    COLOR_HEADER_BG = colors.HexColor("#F2F4F8")
    COLOR_SPT_GRID = colors.HexColor("#D8D8D8")
    COLOR_SPT_LINE = colors.HexColor("#1A1A1A")
except ImportError:
    HAS_REPORTLAB = False
    A4 = (595.27, 841.89)
    colors = None
    canvas = None
    getSampleStyleSheet = None
    ParagraphStyle = None
    Paragraph = None
    COLOR_BORDER = "#1A1A1A"
    COLOR_RULER = "#222222"
    COLOR_WATER = "#0055B8"
    COLOR_UDS = "#964B00"
    COLOR_CORE = "#C8102E"
    COLOR_HEADER_BG = "#F2F4F8"
    COLOR_SPT_GRID = "#D8D8D8"
    COLOR_SPT_LINE = "#1A1A1A"

PAGE_WIDTH, PAGE_HEIGHT = 595.27, 841.89  # A4 pt
MARGIN_LEFT = 18.0
MARGIN_RIGHT = 18.0
MARGIN_TOP = 16.0
MARGIN_BOTTOM = 16.0

PRINTABLE_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT   # 559.27 pt
PRINTABLE_HEIGHT = PAGE_HEIGHT - MARGIN_TOP - MARGIN_BOTTOM # 809.89 pt

HEADER_TITLE_HEIGHT = 34.0
HEADER_META_HEIGHT = 86.0
HEADER_STRIP_HEIGHT = 15.0
TABLE_HEADER_HEIGHT = 38.0

FOOTER_LEGEND_HEIGHT = 44.0
FOOTER_REMARKS_HEIGHT = 28.0
FOOTER_SIGNATURE_HEIGHT = 42.0
FOOTER_STRIP_HEIGHT = 14.0

DEPTH_PER_PAGE = 15.0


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


class BorelogPDFGenerator:
    def __init__(self, data: dict):
        self.data = data
        self.ground_rl = float(data.get("ground_rl", 0.0) or 0.0)
        self.total_depth = float(data.get("total_depth", 15.0) or 15.0)
        self.depth_per_page = float(data.get("depth_per_page", DEPTH_PER_PAGE) or DEPTH_PER_PAGE)
        self.total_pages = max(1, math.ceil(self.total_depth / self.depth_per_page))

    def generate_pdf(self) -> bytes:
        if not HAS_REPORTLAB:
            raise RuntimeError("The 'reportlab' package is not installed in your backend environment. Please run: pip install reportlab")
        buffer = BytesIO()
        c = canvas.Canvas(buffer, pagesize=A4)
        c.setTitle(f"Borehole Log - {self.data.get('borehole_id', 'BH-13')}")
        c.setAuthor(str(self.data.get("investigation_agency") or "GeoTrack Engineering Platform"))

        for page_num in range(1, self.total_pages + 1):
            self._render_page(c, page_num)
            c.showPage()

        permeability_tests = self.data.get("permeability_tests") or []
        for idx, perm_test in enumerate(permeability_tests, start=1):
            self._render_permeability_page(c, perm_test, idx, len(permeability_tests))
            c.showPage()

        c.save()
        buffer.seek(0)
        return buffer.getvalue()

    def _render_permeability_page(self, c: canvas.Canvas, test_data: dict, sheet_idx: int, total_sheets: int):
        """Render Observation and Calculation Sheet for Field Permeability Test (IS 5529 Part-1 2013 RA 2019)."""
        box_x = MARGIN_LEFT
        box_y = MARGIN_BOTTOM
        box_w = PRINTABLE_WIDTH
        box_h = PRINTABLE_HEIGHT

        c.setStrokeColor(COLOR_BORDER)
        c.setLineWidth(1.2)
        c.rect(box_x, box_y, box_w, box_h)

        # 1. TOP HEADER WITH LOGOS & TITLE
        y_cursor = box_y + box_h
        header_h = 38.0
        header_bot = y_cursor - header_h

        gmrc_logo = find_logo("gmrc-logo.png")
        if gmrc_logo and os.path.exists(gmrc_logo):
            try:
                c.drawImage(gmrc_logo, box_x + 6, header_bot + 4, width=28, height=30, preserveAspectRatio=True, mask='auto')
            except Exception:
                pass

        agency_logo = self.data.get("company_logo_path") or ""
        if not (agency_logo and os.path.exists(agency_logo)):
            agency_logo = find_logo("GOMA EC LOGO.png")
        if agency_logo and os.path.exists(agency_logo):
            try:
                c.drawImage(agency_logo, box_x + box_w - 95, header_bot + 5, width=88, height=28, preserveAspectRatio=True, mask='auto')
            except Exception:
                pass

        c.setFillColor(colors.black)
        c.setFont("Helvetica-Bold", 10.5)
        c.drawCentredString(
            box_x + box_w / 2.0,
            header_bot + 16,
            "OBSERVATION AND CALCULATION SHEET FOR FIELD PERMEABILITY TEST"
        )
        c.setStrokeColor(COLOR_BORDER)
        c.setLineWidth(0.8)
        c.line(box_x, header_bot, box_x + box_w, header_bot)

        # 2. NAME OF WORK / BOREHOLE METADATA BAR
        styles = getSampleStyleSheet()
        style_meta = ParagraphStyle('PermMeta', parent=styles['Normal'], fontName='Helvetica', fontSize=6.8, leading=8.5, textColor=colors.black)
        col_mid = box_x + box_w * 0.58

        work_name_esc = html.escape(str(self.data.get('name_of_work', '') or ''))
        client_esc = html.escape(str(self.data.get('client_name', '') or ''))
        bh_id_esc = html.escape(str(self.data.get('borehole_id', '') or ''))
        loc_esc = html.escape(str(self.data.get('location', '') or ''))

        p_left = Paragraph(
            f"<b>Name of Work :</b> {work_name_esc}<br/>"
            f"<b>Client :</b> {client_esc}",
            style_meta
        )
        _, lh = p_left.wrap((col_mid - box_x) - 10, 120)

        p_right = Paragraph(
            f"<b>Borehole No. :</b> {bh_id_esc}<br/>"
            f"<b>Location / Chainage :</b> {loc_esc}",
            style_meta
        )
        _, rh = p_right.wrap((box_x + box_w - col_mid) - 10, 120)

        meta_h = max(34.0, lh + 8.0, rh + 8.0)
        meta_bot = header_bot - meta_h
        c.setFillColor(COLOR_HEADER_BG)
        c.rect(box_x, meta_bot, box_w, meta_h, fill=1, stroke=0)
        c.setStrokeColor(COLOR_BORDER)
        c.line(box_x, meta_bot, box_x + box_w, meta_bot)
        c.line(col_mid, header_bot, col_mid, meta_bot)

        p_left.drawOn(c, box_x + 5, header_bot - 4 - lh)
        p_right.drawOn(c, col_mid + 5, header_bot - 4 - rh)

        # 3. 7-ROW PARAMETER TABLE
        param_rows = [
            ("1", "Depth of Borehole (m)", test_data.get("depth_of_borehole") or ""),
            ("2", "Depth of Casing Pipe (m)", test_data.get("depth_of_casing_pipe") or ""),
            ("3", "Length of the test Section (L) (m)", test_data.get("test_section_length") or ""),
            ("4", "Diameter of the Borehole or Casing Pipe (d)", test_data.get("borehole_diameter") or ""),
            ("5", "Temperature during Test", test_data.get("temperature") or ""),
            ("6", "Groundwater Level (if Encountered)", test_data.get("groundwater_level") or ""),
            ("7", "Remarks", test_data.get("remarks") or ""),
        ]

        row_h = 24.0
        col_sr_w = 34.0
        col_lbl_w = 245.0
        x_sr_end = box_x + col_sr_w
        x_lbl_end = x_sr_end + col_lbl_w

        y = meta_bot
        for sr, label, val in param_rows:
            next_y = y - row_h
            c.setStrokeColor(COLOR_BORDER)
            c.setLineWidth(0.6)
            c.line(box_x, next_y, box_x + box_w, next_y)
            c.line(x_sr_end, y, x_sr_end, next_y)
            c.line(x_lbl_end, y, x_lbl_end, next_y)

            c.setFillColor(colors.black)
            c.setFont("Helvetica-Bold", 8.0)
            c.drawCentredString(box_x + col_sr_w / 2.0, next_y + 8.5, sr)
            c.drawString(x_sr_end + 8, next_y + 8.5, label)

            c.setFont("Helvetica", 8.0)
            val_str = str(val).strip()
            if sr in ("1", "2", "3") and val_str and not val_str.lower().endswith("m"):
                val_str = f"{val_str} m"
            c.drawString(x_lbl_end + 8, next_y + 8.5, val_str[:75])
            y = next_y

        # 4. STANDARD BANNER: As Per IS 5529 (Part-1) 2013 (RA 2019)
        banner_h = 24.0
        banner_bot = y - banner_h
        c.setFillColor(COLOR_HEADER_BG)
        c.rect(box_x, banner_bot, box_w, banner_h, fill=1, stroke=0)
        c.setStrokeColor(COLOR_BORDER)
        c.setLineWidth(0.8)
        c.line(box_x, banner_bot, box_x + box_w, banner_bot)

        c.setFillColor(colors.black)
        c.setFont("Helvetica-Bold", 9.0)
        banner_txt = "As Per IS 5529 (Part-1) 2013 (RA 2019)"
        c.drawCentredString(box_x + box_w / 2.0, banner_bot + 8.0, banner_txt)
        tw = c.stringWidth(banner_txt, "Helvetica-Bold", 9.0)
        c.line(box_x + box_w / 2.0 - tw / 2.0, banner_bot + 6.5, box_x + box_w / 2.0 + tw / 2.0, banner_bot + 6.5)

        # 5. OBSERVATION TABLE
        obs_col_widths = [34.0, 80.0, 128.0, 128.0, 68.0, box_w - (34.0 + 80.0 + 128.0 + 128.0 + 68.0)]
        obs_x = [box_x]
        for w in obs_col_widths:
            obs_x.append(obs_x[-1] + w)

        obs_hdr_h = 34.0
        obs_hdr_bot = banner_bot - obs_hdr_h
        c.setFillColor(COLOR_HEADER_BG)
        c.rect(box_x, obs_hdr_bot, box_w, obs_hdr_h, fill=1, stroke=0)
        c.setStrokeColor(COLOR_BORDER)
        c.setLineWidth(0.8)
        c.line(box_x, obs_hdr_bot, box_x + box_w, obs_hdr_bot)
        for xv in obs_x[1:-1]:
            c.line(xv, banner_bot, xv, obs_hdr_bot)

        style_hdr = ParagraphStyle(
            'ObsHdr',
            parent=styles['Normal'],
            fontName='Helvetica-Bold',
            fontSize=7.2,
            leading=8.8,
            alignment=1,
            textColor=colors.black
        )
        headers = [
            "Sr No.",
            "Time in<br/>Minutes [t]",
            "Water Level from top of<br/>the Intake Pipe [cm]",
            "Height (H) of water level<br/>at time (t) [cm]",
            "Ht / Ho",
            "Remarks"
        ]
        for idx, htxt in enumerate(headers):
            cw = obs_col_widths[idx]
            ph_obj = Paragraph(htxt, style_hdr)
            _, hh = ph_obj.wrap(cw - 6, obs_hdr_h)
            ph_obj.drawOn(c, obs_x[idx] + 3, obs_hdr_bot + (obs_hdr_h - hh) / 2.0)

        observations = test_data.get("observations") or []
        if not observations:
            observations = [
                {"sr_no": i + 1, "time_min": t, "water_level_intake_cm": "", "height_h_cm": "", "ht_ho": "", "remarks": ""}
                for i, t in enumerate(["0.0", "0.3", "1.0", "2.0", "5.0", "10.0", "15.0", "30.0", "60.0"])
            ]

        obs_row_h = 24.0
        cur_y = obs_hdr_bot
        for idx, obs in enumerate(observations):
            next_y = cur_y - obs_row_h
            if next_y < box_y + 72.0:
                break
            c.setStrokeColor(COLOR_BORDER)
            c.setLineWidth(0.6)
            c.line(box_x, next_y, box_x + box_w, next_y)
            for xv in obs_x[1:-1]:
                c.line(xv, cur_y, xv, next_y)

            c.setFillColor(colors.black)
            c.setFont("Helvetica-Bold", 7.8)
            c.drawCentredString(obs_x[0] + obs_col_widths[0] / 2.0, next_y + 8.5, str(obs.get("sr_no") or (idx + 1)))
            c.drawCentredString(obs_x[1] + obs_col_widths[1] / 2.0, next_y + 8.5, str(obs.get("time_min") or ""))

            c.setFont("Helvetica", 7.8)
            c.drawCentredString(obs_x[2] + obs_col_widths[2] / 2.0, next_y + 8.5, str(obs.get("water_level_intake_cm") or ""))
            c.drawCentredString(obs_x[3] + obs_col_widths[3] / 2.0, next_y + 8.5, str(obs.get("height_h_cm") or ""))

            c.setFont("Helvetica-Bold", 7.8)
            c.drawCentredString(obs_x[4] + obs_col_widths[4] / 2.0, next_y + 8.5, str(obs.get("ht_ho") or ""))

            c.setFont("Helvetica", 7.4)
            c.drawString(obs_x[5] + 6, next_y + 8.5, str(obs.get("remarks") or "")[:32])
            cur_y = next_y

        # 6. FOOTER SIGNATURE BLOCK & BOTTOM STRIP
        strip_top = box_y + FOOTER_STRIP_HEIGHT
        sign_h = 54.0
        sign_top = strip_top + sign_h

        c.setStrokeColor(COLOR_BORDER)
        c.setLineWidth(0.8)
        c.line(box_x, sign_top, box_x + box_w, sign_top)
        c.line(box_x, strip_top, box_x + box_w, strip_top)

        half_x = box_x + box_w / 2.0
        c.line(half_x, sign_top, half_x, strip_top)

        tested_by = (test_data.get("tested_by") or "").strip() or "__________________________"
        checked_by = (test_data.get("checked_by") or "").strip() or "__________________________"

        c.setFillColor(colors.black)
        c.setFont("Helvetica-Bold", 8.0)
        c.drawString(box_x + 12, sign_top - 16, "Tested By")
        c.drawString(half_x + 12, sign_top - 16, "Checked By")

        c.setFont("Helvetica", 8.0)
        c.drawString(box_x + 12, sign_top - 32, f"Name : {tested_by}")
        c.drawString(box_x + 12, sign_top - 45, "Sign & Date : ________________________")

        c.drawString(half_x + 12, sign_top - 32, f"Name : {checked_by}")
        c.drawString(half_x + 12, sign_top - 45, "Sign & Date : ________________________")

        # Bottom Strip
        c.setFont("Helvetica-Bold", 7.5)
        c.drawString(box_x + 6, box_y + 4.0, f"Bore Log No.: {self.data.get('borehole_id', '')}")
        c.drawRightString(
            box_x + box_w - 6,
            box_y + 4.0,
            f"Field Permeability Observation Sheet {sheet_idx} of {total_sheets}"
        )

    def _render_page(self, c: canvas.Canvas, page_num: int):
        start_depth = (page_num - 1) * self.depth_per_page
        end_depth = min(page_num * self.depth_per_page, self.total_depth)
        is_last_page = (page_num == self.total_pages)

        if is_last_page:
            footer_total_h = FOOTER_LEGEND_HEIGHT + FOOTER_REMARKS_HEIGHT + FOOTER_SIGNATURE_HEIGHT + FOOTER_STRIP_HEIGHT
        else:
            footer_total_h = FOOTER_LEGEND_HEIGHT + FOOTER_REMARKS_HEIGHT + FOOTER_STRIP_HEIGHT

        box_x = MARGIN_LEFT
        box_y = MARGIN_BOTTOM
        box_w = PRINTABLE_WIDTH
        box_h = PRINTABLE_HEIGHT

        c.setStrokeColor(COLOR_BORDER)
        c.setLineWidth(1.2)
        c.rect(box_x, box_y, box_w, box_h)

        # -------------------------------------------------------------
        # 1. TOP HEADER: LOGOS & TITLE
        # -------------------------------------------------------------
        y_cursor = box_y + box_h
        header_bot = y_cursor - HEADER_TITLE_HEIGHT

        gmrc_logo = find_logo("gmrc-logo.png")
        if gmrc_logo and os.path.exists(gmrc_logo):
            try:
                c.drawImage(gmrc_logo, box_x + 6, header_bot + 2, width=28, height=30, preserveAspectRatio=True, mask='auto')
            except Exception:
                pass

        agency_logo = self.data.get("company_logo_path") or ""
        if not (agency_logo and os.path.exists(agency_logo)):
            agency_logo = find_logo("GOMA EC LOGO.png")
        if agency_logo and os.path.exists(agency_logo):
            try:
                c.drawImage(agency_logo, box_x + box_w - 95, header_bot + 3, width=88, height=28, preserveAspectRatio=True, mask='auto')
            except Exception:
                pass

        c.setFont("Helvetica-Bold", 13.0)
        c.setFillColor(colors.black)
        c.drawCentredString(box_x + box_w / 2.0, header_bot + 11, "GEOTECHNICAL BOREHOLE LOG")
        
        c.setStrokeColor(COLOR_BORDER)
        c.setLineWidth(0.8)
        c.line(box_x, header_bot, box_x + box_w, header_bot)

        # -------------------------------------------------------------
        # 2. TOP METADATA BLOCK
        # -------------------------------------------------------------
        meta_top = header_bot
        meta_bot = meta_top - HEADER_META_HEIGHT
        c.line(box_x, meta_bot, box_x + box_w, meta_bot)

        col_split_x = box_x + box_w * 0.52
        c.line(col_split_x, meta_top, col_split_x, meta_bot)

        styles = getSampleStyleSheet()
        style_meta = ParagraphStyle('MetaVal', parent=styles['Normal'], fontName='Helvetica', fontSize=5.9, leading=7.0, textColor=colors.black)

        # LEFT COLUMN
        left_w = (col_split_x - box_x) - 8.0
        cur_y = meta_top - 2.0

        work_val = html.escape(str(self.data.get('name_of_work', '') or ''))
        p_proj = Paragraph(f"<b>Name of Work :</b> {work_val}", style_meta)
        pw, ph = p_proj.wrap(left_w, 30)
        p_proj.drawOn(c, box_x + 5, cur_y - ph)
        cur_y -= (ph + 1.5)

        loi_val = html.escape(str(self.data.get('loi_no', '') or 'GMRC/GEOTECH-2/PH-3(C)/2026'))
        p_loi = Paragraph(f"<b>LOI No. :</b> {loi_val}", style_meta)
        pw, ph = p_loi.wrap(left_w, 9)
        p_loi.drawOn(c, box_x + 5, cur_y - ph)
        cur_y -= (ph + 1.5)

        stretch_val = html.escape(str(self.data.get('stretch', '') or ''))
        if stretch_val:
            p_str = Paragraph(f"<b>Stretch :</b> {stretch_val}", style_meta)
            pw, ph = p_str.wrap(left_w, 15)
            p_str.drawOn(c, box_x + 5, cur_y - ph)
            cur_y -= (ph + 1.5)

        cli_val = html.escape(str(self.data.get('client_name', '') or ''))
        p_cli = Paragraph(f"<b>Client :</b> {cli_val}", style_meta)
        pw, ph = p_cli.wrap(left_w, 9)
        p_cli.drawOn(c, box_x + 5, cur_y - ph)
        cur_y -= (ph + 1.5)

        c.setFont("Helvetica-Bold", 6.2)
        c.drawString(box_x + 5, cur_y - 5.5, "Drilling Method")
        c.drawString(box_x + 65, cur_y - 5.5, ":")
        c.setFont("Helvetica", 6.2)
        c.drawString(box_x + 72, cur_y - 5.5, str(self.data.get("drilling_method", "Rotary Wash / Core")))
        cur_y -= 8.0

        c.setFont("Helvetica-Bold", 6.2)
        c.drawString(box_x + 5, cur_y - 5.5, "Borehole Diameter")
        c.drawString(box_x + 65, cur_y - 5.5, ":")
        c.setFont("Helvetica", 6.2)
        c.drawString(box_x + 72, cur_y - 5.5, str(self.data.get("borehole_dia", "101 mm")))

        # RIGHT COLUMN
        r_y = meta_top - 3.0
        r_line_h = 9.8
        gw_val = self.data.get('water_level_depth', '')
        gw_str = f"{gw_val} m" if gw_val else "Not Encountered"

        r_fields = [
            ("Borehole ID", str(self.data.get('borehole_id', 'BH-13'))),
            ("Location / Chainage", str(self.data.get('location', ''))),
            ("Coordinates", str(self.data.get('coordinates', ''))),
            ("Ground Level (RL)", f"{self.ground_rl:.3f} m"),
            ("Borehole Depth", f"{self.total_depth:.2f} m"),
            ("Drilling Date", str(self.data.get("drilling_date", "05-02-2025 to 07-02-2025"))),
            ("Drilling Rig & Operator", str(self.data.get("rig_and_operator", "RIG-01 & ABC"))),
            ("Groundwater Level", gw_str),
        ]

        for label, val in r_fields:
            c.setFont("Helvetica-Bold", 6.2)
            c.drawString(col_split_x + 5, r_y - 5.5, label)
            c.drawString(col_split_x + 85, r_y - 5.5, ":")
            c.setFont("Helvetica" if label != "Borehole ID" else "Helvetica-Bold", 6.2)
            c.drawString(col_split_x + 91, r_y - 5.5, str(val)[:38])
            r_y -= r_line_h

        # -------------------------------------------------------------
        # 3. SUB-HEADER STRIP
        # -------------------------------------------------------------
        strip_top = meta_bot
        strip_bot = strip_top - HEADER_STRIP_HEIGHT
        c.line(box_x, strip_bot, box_x + box_w, strip_bot)

        end_page_depth = min(start_depth + self.depth_per_page, self.total_depth)
        c.setFont("Helvetica-Bold", 8.2)
        c.drawString(box_x + 6, strip_bot + 4.0, f"{self.data.get('borehole_id', 'BH-13')} : {start_depth:.2f} m to {end_page_depth:.2f} m")
        page_info_str = f"Page {page_num} of {self.total_pages}   (Depth {start_depth:.2f} - {end_page_depth:.2f} m)"
        c.drawRightString(box_x + box_w - 6, strip_bot + 4.0, page_info_str)

        # -------------------------------------------------------------
        # 4. TABLE HEADER & REFINED COLUMNS
        # -------------------------------------------------------------
        tbl_top = strip_bot
        tbl_header_bot = tbl_top - TABLE_HEADER_HEIGHT
        
        grid_top = tbl_header_bot
        grid_bot = box_y + footer_total_h

        col_w = {
            "depth": 25.0,
            "rl": 24.0,
            "wl": 18.0,
            "desc": 142.27,
            "s_sym": 18.0,
            "s_id": 36.0,
            "s_from": 18.0,
            "s_to": 18.0,
            "spt_n1": 11.0,
            "spt_n2": 11.0,
            "spt_n3": 11.0,
            "spt_n": 14.0,
            "spt_plot": 65.0,
            "tcr": 24.0,
            "scr": 24.0,
            "rqd": 24.0,
            "remarks": 67.0
        }

        x_pts = {}
        curr_x = box_x
        x_pts["depth_left"] = curr_x
        curr_x += col_w["depth"]
        x_pts["rl_left"] = curr_x
        curr_x += col_w["rl"]
        x_pts["wl_left"] = curr_x
        curr_x += col_w["wl"]
        x_pts["desc_left"] = curr_x
        curr_x += col_w["desc"]
        x_pts["desc_right"] = curr_x
        
        x_pts["sample_left"] = curr_x
        x_pts["s_sym_left"] = curr_x
        curr_x += col_w["s_sym"]
        x_pts["s_id_left"] = curr_x
        curr_x += col_w["s_id"]
        x_pts["s_from_left"] = curr_x
        curr_x += col_w["s_from"]
        x_pts["s_to_left"] = curr_x
        curr_x += col_w["s_to"]
        x_pts["sample_right"] = curr_x

        x_pts["spt_left"] = curr_x
        x_pts["n1_left"] = curr_x
        curr_x += col_w["spt_n1"]
        x_pts["n2_left"] = curr_x
        curr_x += col_w["spt_n2"]
        x_pts["n3_left"] = curr_x
        curr_x += col_w["spt_n3"]
        x_pts["n_left"] = curr_x
        curr_x += col_w["spt_n"]
        x_pts["spt_right"] = curr_x

        x_pts["plot_left"] = curr_x
        curr_x += col_w["spt_plot"]
        x_pts["plot_right"] = curr_x

        x_pts["core_left"] = curr_x
        x_pts["tcr_left"] = curr_x
        curr_x += col_w["tcr"]
        x_pts["scr_left"] = curr_x
        curr_x += col_w["scr"]
        x_pts["rqd_left"] = curr_x
        curr_x += col_w["rqd"]
        x_pts["core_right"] = curr_x

        x_pts["remarks_left"] = curr_x
        curr_x += col_w["remarks"]
        x_pts["remarks_right"] = box_x + box_w

        self._render_table_header(c, tbl_top, tbl_header_bot, x_pts)

        scale = (grid_top - grid_bot) / self.depth_per_page
        if is_last_page and (start_depth <= self.total_depth <= start_depth + self.depth_per_page):
            y_term = grid_top - ((self.total_depth - start_depth) * scale)
            col_lines_bot = max(y_term, grid_bot)
        else:
            col_lines_bot = grid_bot

        self._render_depth_scale_and_rl(c, grid_top, grid_bot, start_depth, end_depth, x_pts, col_lines_bot)
        self._render_strata(c, grid_top, grid_bot, start_depth, x_pts)
        self._render_water_level(c, grid_top, grid_bot, start_depth, x_pts)
        self._render_spt_plot(c, grid_top, grid_bot, start_depth, x_pts, col_lines_bot)
        self._render_samples_and_spt(c, grid_top, grid_bot, start_depth, x_pts, is_last_page)

        if is_last_page:
            self._render_termination_summary(c, grid_top, grid_bot, start_depth, x_pts)

        c.setStrokeColor(COLOR_BORDER)
        c.setLineWidth(0.8)
        cols_to_draw = [
            "depth_left", "rl_left", "wl_left", "desc_left", 
            "sample_left", "s_id_left", "s_from_left", "s_to_left",
            "spt_left", "n2_left", "n3_left", "n_left",
            "plot_left", "core_left", "scr_left", "rqd_left", "remarks_left", "remarks_right"
        ]
        for key in cols_to_draw:
            x = x_pts[key]
            c.line(x, tbl_header_bot, x, col_lines_bot)

        # -------------------------------------------------------------
        # 5. FOOTER BLOCK
        # -------------------------------------------------------------
        self._render_footer(c, box_x, box_y, box_w, page_num, is_last_page)

    def _render_table_header(self, c: canvas.Canvas, top: float, bot: float, x_pts: dict):
        c.setStrokeColor(COLOR_BORDER)
        c.setLineWidth(0.8)
        c.line(MARGIN_LEFT, bot, MARGIN_LEFT + PRINTABLE_WIDTH, bot)

        mid_y = bot + 18.0

        c.setFont("Helvetica-Bold", 6.5)
        c.drawCentredString((x_pts["depth_left"] + x_pts["rl_left"])/2, top - 15, "Depth")
        c.drawCentredString((x_pts["depth_left"] + x_pts["rl_left"])/2, top - 25, "(m)")
        c.line(x_pts["rl_left"], top, x_pts["rl_left"], bot)

        c.drawCentredString((x_pts["rl_left"] + x_pts["wl_left"])/2, top - 15, "RL")
        c.drawCentredString((x_pts["rl_left"] + x_pts["wl_left"])/2, top - 25, "(m)")
        c.line(x_pts["wl_left"], top, x_pts["wl_left"], bot)

        c.setFont("Helvetica-Bold", 5.8)
        c.drawCentredString((x_pts["wl_left"] + x_pts["desc_left"])/2, top - 15, "Water")
        c.drawCentredString((x_pts["wl_left"] + x_pts["desc_left"])/2, top - 25, "Level")
        c.line(x_pts["desc_left"], top, x_pts["desc_left"], bot)

        c.setFont("Helvetica-Bold", 7.8)
        c.drawCentredString((x_pts["desc_left"] + x_pts["desc_right"])/2, top - 20, "Soil / Rock Description")
        c.line(x_pts["desc_right"], top, x_pts["desc_right"], bot)

        c.setFont("Helvetica-Bold", 6.8)
        c.drawCentredString((x_pts["sample_left"] + x_pts["sample_right"])/2, top - 11, "Sample Taken")
        c.line(x_pts["sample_left"], mid_y, x_pts["sample_right"], mid_y)
        
        c.setFont("Helvetica-Bold", 5.5)
        c.drawCentredString((x_pts["s_sym_left"] + x_pts["s_id_left"])/2, mid_y - 11, "Symbol")
        c.line(x_pts["s_id_left"], mid_y, x_pts["s_id_left"], bot)

        c.drawCentredString((x_pts["s_id_left"] + x_pts["s_from_left"])/2, mid_y - 8, "Sample")
        c.drawCentredString((x_pts["s_id_left"] + x_pts["s_from_left"])/2, mid_y - 15, "ID")
        c.line(x_pts["s_from_left"], mid_y, x_pts["s_from_left"], bot)

        c.drawCentredString((x_pts["s_from_left"] + x_pts["s_to_left"])/2, mid_y - 8, "From")
        c.drawCentredString((x_pts["s_from_left"] + x_pts["s_to_left"])/2, mid_y - 15, "(m)")
        c.line(x_pts["s_to_left"], mid_y, x_pts["s_to_left"], bot)

        c.drawCentredString((x_pts["s_to_left"] + x_pts["sample_right"])/2, mid_y - 8, "To")
        c.drawCentredString((x_pts["s_to_left"] + x_pts["sample_right"])/2, mid_y - 15, "(m)")
        c.line(x_pts["sample_right"], top, x_pts["sample_right"], bot)

        c.setFont("Helvetica-Bold", 6.8)
        c.drawCentredString((x_pts["spt_left"] + x_pts["spt_right"])/2, top - 11, "SPT")
        c.line(x_pts["spt_left"], mid_y, x_pts["spt_right"], mid_y)

        c.setFont("Helvetica-Bold", 5.5)
        c.drawCentredString((x_pts["n1_left"] + x_pts["n2_left"])/2, mid_y - 11, "N1")
        c.line(x_pts["n2_left"], mid_y, x_pts["n2_left"], bot)

        c.drawCentredString((x_pts["n2_left"] + x_pts["n3_left"])/2, mid_y - 11, "N2")
        c.line(x_pts["n3_left"], mid_y, x_pts["n3_left"], bot)

        c.drawCentredString((x_pts["n3_left"] + x_pts["n_left"])/2, mid_y - 11, "N3")
        c.line(x_pts["n_left"], mid_y, x_pts["n_left"], bot)

        c.drawCentredString((x_pts["n_left"] + x_pts["spt_right"])/2, mid_y - 11, "N")
        c.line(x_pts["spt_right"], top, x_pts["spt_right"], bot)

        c.setFont("Helvetica-Bold", 6.5)
        c.drawCentredString((x_pts["plot_left"] + x_pts["plot_right"])/2, top - 11, "SPT 'N' Value")
        c.line(x_pts["plot_left"], mid_y, x_pts["plot_right"], mid_y)

        c.setFont("Helvetica", 4.8)
        plot_w = x_pts["plot_right"] - x_pts["plot_left"]
        for idx, val in enumerate([0, 20, 40, 60, 80, 100]):
            vx = x_pts["plot_left"] + (idx * (plot_w / 5.0))
            if idx == 0:
                c.drawString(vx + 1.0, mid_y - 11, str(val))
            elif idx == 5:
                c.drawRightString(vx - 1.0, mid_y - 11, str(val))
            else:
                c.drawCentredString(vx, mid_y - 11, str(val))
        c.line(x_pts["plot_right"], top, x_pts["plot_right"], bot)

        c.setFont("Helvetica-Bold", 6.5)
        c.drawCentredString((x_pts["core_left"] + x_pts["core_right"])/2, top - 11, "Core Recovery")
        c.line(x_pts["core_left"], mid_y, x_pts["core_right"], mid_y)

        c.setFont("Helvetica-Bold", 5.2)
        c.drawCentredString((x_pts["tcr_left"] + x_pts["scr_left"])/2, mid_y - 8, "TCR")
        c.drawCentredString((x_pts["tcr_left"] + x_pts["scr_left"])/2, mid_y - 15, "(%)")
        c.line(x_pts["scr_left"], mid_y, x_pts["scr_left"], bot)

        c.drawCentredString((x_pts["scr_left"] + x_pts["rqd_left"])/2, mid_y - 8, "SCR")
        c.drawCentredString((x_pts["scr_left"] + x_pts["rqd_left"])/2, mid_y - 15, "(%)")
        c.line(x_pts["rqd_left"], mid_y, x_pts["rqd_left"], bot)

        c.drawCentredString((x_pts["rqd_left"] + x_pts["core_right"])/2, mid_y - 8, "RQD")
        c.drawCentredString((x_pts["rqd_left"] + x_pts["core_right"])/2, mid_y - 15, "(%)")
        c.line(x_pts["core_right"], top, x_pts["core_right"], bot)

        c.setFont("Helvetica-Bold", 6.8)
        c.drawCentredString((x_pts["remarks_left"] + x_pts["remarks_right"])/2, top - 20, "Remarks")

    def _render_depth_scale_and_rl(self, c: canvas.Canvas, top: float, bot: float, start_depth: float, end_depth: float, x_pts: dict, col_lines_bot: float):
        grid_h = top - bot
        scale = grid_h / self.depth_per_page
        ruler_x = x_pts["rl_left"]
        
        total_subdivisions = int(self.depth_per_page * 10)
        for step in range(total_subdivisions + 1):
            depth_val = start_depth + (step * 0.1)
            if depth_val > self.total_depth + 0.001:
                break

            y = top - ((depth_val - start_depth) * scale)
            if y < col_lines_bot - 0.5:
                break

            is_meter = (step % 10 == 0)
            is_half_meter = (step % 5 == 0)

            c.setStrokeColor(COLOR_RULER)
            if is_meter:
                c.setLineWidth(0.8)
                c.line(ruler_x - 7.0, y, ruler_x, y)
                c.setFont("Helvetica-Bold", 6.2)
                c.setFillColor(colors.black)
                c.drawRightString(ruler_x - 8.5, y - 2.2, f"{depth_val:.1f}")

                rl_val = self.ground_rl - depth_val
                c.setFont("Helvetica", 6.0)
                c.drawCentredString((x_pts["rl_left"] + x_pts["wl_left"])/2, y - 2.2, f"{rl_val:.2f}")
                c.line(x_pts["wl_left"] - 3.0, y, x_pts["wl_left"], y)
            elif is_half_meter:
                c.setLineWidth(0.5)
                c.line(ruler_x - 4.5, y, ruler_x, y)
            else:
                c.setLineWidth(0.3)
                c.line(ruler_x - 2.5, y, ruler_x, y)

    def _render_spt_plot(self, c: canvas.Canvas, top: float, bot: float, start_depth: float, x_pts: dict, col_lines_bot: float):
        plot_left = x_pts["plot_left"]
        plot_right = x_pts["plot_right"]
        plot_w = plot_right - plot_left
        grid_h = top - bot
        scale = grid_h / self.depth_per_page

        c.saveState()
        c.setStrokeColor(COLOR_SPT_GRID)
        c.setLineWidth(0.4)
        c.setDash(1, 2)
        for i in range(1, 5):
            gx = plot_left + (i * (plot_w / 5.0))
            c.line(gx, top, gx, col_lines_bot)
        c.restoreState()

        samples = self.data.get("samples", [])
        spt_points = []

        for s in samples:
            if "SPT" not in str(s.get("sample_type", "")).upper():
                continue
            try:
                s_from = float(s.get("from_depth", 0))
                s_to = float(s.get("to_depth", s_from + 0.45))
                n_str = str(s.get("n_val", s.get("n_value", ""))).strip()
                if not n_str or n_str == "-":
                    continue
                m_n = re.search(r'(\d+(?:\.\d+)?)', n_str)
                if not m_n:
                    continue
                n_val = float(m_n.group(1))
            except (ValueError, TypeError):
                continue

            page_min = start_depth
            page_max = start_depth + self.depth_per_page
            if s_from > page_max or s_to < page_min:
                continue

            mid_d = (s_from + s_to) / 2.0
            if page_min <= mid_d <= page_max:
                pt_y = top - ((mid_d - page_min) * scale)
                n_clamped = min(max(n_val, 0.0), 100.0)
                pt_x = plot_left + (n_clamped * (plot_w / 100.0))
                spt_points.append((pt_x, pt_y, n_val))

        spt_points.sort(key=lambda p: -p[1])

        if len(spt_points) > 1:
            c.saveState()
            c.setStrokeColor(COLOR_SPT_LINE)
            c.setLineWidth(0.7)
            c.setDash(2, 2)
            for idx in range(len(spt_points) - 1):
                p1 = spt_points[idx]
                p2 = spt_points[idx + 1]
                c.line(p1[0], p1[1], p2[0], p2[1])
            c.restoreState()

        for pt_x, pt_y, n_val in spt_points:
            c.setFillColor(colors.black)
            c.circle(pt_x, pt_y, 2.2, fill=1, stroke=0)

    def _render_strata(self, c: canvas.Canvas, top: float, bot: float, start_depth: float, x_pts: dict):
        grid_h = top - bot
        scale = grid_h / self.depth_per_page
        strata = self.data.get("strata", [])

        styles = getSampleStyleSheet()
        desc_style = ParagraphStyle('StratumDesc', parent=styles['Normal'], fontName='Helvetica', fontSize=6.2, leading=7.5, textColor=colors.black)
        rem_style = ParagraphStyle('StratumRem', parent=styles['Normal'], fontName='Helvetica', fontSize=5.8, leading=7.0, textColor=colors.black)

        for st in strata:
            try:
                st_from = float(st.get("from_depth", 0))
                st_to = float(st.get("to_depth", st_from + 1.0))
            except (ValueError, TypeError):
                continue

            page_min = start_depth
            page_max = start_depth + self.depth_per_page

            if st_to <= page_min or st_from >= page_max:
                continue

            render_from = max(st_from, page_min)
            render_to = min(st_to, page_max)

            y_stratum_top = top - ((render_from - page_min) * scale)
            y_stratum_bot = top - ((render_to - page_min) * scale)

            c.setStrokeColor(COLOR_BORDER)
            c.setLineWidth(0.8)
            c.line(x_pts["desc_left"], y_stratum_top, x_pts["desc_right"], y_stratum_top)
            c.line(x_pts["remarks_left"], y_stratum_top, x_pts["remarks_right"], y_stratum_top)

            st_name = html.escape(st.get("title", st.get("stratum_title", "")).strip())
            st_desc = html.escape(st.get("description", "").strip())

            depth_header = f"{st_from:.2f} - {st_to:.2f} m"
            if st_from < page_min:
                depth_header += " (Cont.)"

            text_x = x_pts["desc_left"] + 4.0
            text_w = (x_pts["desc_right"] - x_pts["desc_left"]) - 8.0

            content_html = f"<b>{html.escape(depth_header)}</b><br/><b>{st_name}</b><br/>{st_desc}"
            p = Paragraph(content_html, desc_style)
            pw, ph = p.wrap(text_w, abs(y_stratum_top - y_stratum_bot))

            p_y = y_stratum_top - ph - 3.0
            p.drawOn(c, text_x, max(p_y, y_stratum_bot + 2.0))

            st_rem = html.escape(str(st.get("remarks", "") or "").strip())
            if st_rem:
                p_rem = Paragraph(st_rem, rem_style)
                rw = (x_pts["remarks_right"] - x_pts["remarks_left"]) - 6.0
                rpw, rph = p_rem.wrap(rw, abs(y_stratum_top - y_stratum_bot))
                p_rem.drawOn(c, x_pts["remarks_left"] + 3.0, max(y_stratum_top - rph - 3.0, y_stratum_bot + 2.0))

    def _render_samples_and_spt(self, c: canvas.Canvas, top: float, bot: float, start_depth: float, x_pts: dict, is_last_page: bool):
        grid_h = top - bot
        scale = grid_h / self.depth_per_page
        samples = self.data.get("samples", [])

        spt_count = 0
        uds_count = 0
        ds_count = 0
        core_count = 0

        for s in samples:
            try:
                s_from = float(s.get("from_depth", 0))
                s_to = float(s.get("to_depth", s_from + 0.45))
            except (ValueError, TypeError):
                continue

            stype = str(s.get("sample_type", s.get("type", "SPT"))).upper()
            if "SPT" in stype:
                spt_count += 1
                default_id = f"SPT-{spt_count:02d}"
            elif "UDS" in stype:
                uds_count += 1
                default_id = f"UDS-{uds_count:02d}"
            elif "DS" in stype:
                ds_count += 1
                default_id = f"DS-{ds_count:02d}"
            elif "CORE" in stype:
                core_count += 1
                default_id = f"CR-{core_count:02d}"
            else:
                default_id = f"S-{spt_count+uds_count+ds_count:02d}"

            sample_id = s.get("sample_id", s.get("sample_code", default_id)) or default_id

            page_min = start_depth
            page_max = start_depth + self.depth_per_page
            
            if s_to <= page_min or s_from >= page_max:
                continue

            render_from = max(s_from, page_min)
            render_to = min(s_to, page_max)

            y_top = top - ((render_from - page_min) * scale)
            y_bot = top - ((render_to - page_min) * scale)
            
            y_top = min(max(y_top, bot), top)
            y_bot = min(max(y_bot, bot), top)
            y_mid = (y_top + y_bot) / 2.0

            sym_cx = (x_pts["s_sym_left"] + x_pts["s_id_left"]) / 2.0
            self._draw_sample_symbol(c, stype, sym_cx, y_top, y_bot, y_mid)

            c.setFont("Helvetica-Bold", 5.8)
            c.setFillColor(colors.black)
            c.drawCentredString((x_pts["s_id_left"] + x_pts["s_from_left"])/2, y_mid - 2.0, str(sample_id))

            c.setFont("Helvetica", 5.8)
            c.drawCentredString((x_pts["s_from_left"] + x_pts["s_to_left"])/2, y_mid - 2.0, f"{s_from:.2f}")
            c.drawCentredString((x_pts["s_to_left"] + x_pts["sample_right"])/2, y_mid - 2.0, f"{s_to:.2f}")

            c.setStrokeColor(COLOR_BORDER)
            c.setLineWidth(0.5)

            if "UDS" in stype:
                c.line(x_pts["sample_left"], y_top, x_pts["sample_right"], y_top)
                c.line(x_pts["sample_left"], y_bot, x_pts["sample_right"], y_bot)

            elif "SPT" in stype:
                c.line(x_pts["sample_left"], y_top, x_pts["spt_right"], y_top)
                c.line(x_pts["sample_left"], y_bot, x_pts["spt_right"], y_bot)

                n1 = s.get("n1", "")
                n2 = s.get("n2", "")
                n3 = s.get("n3", "")
                n_val = s.get("n_val", s.get("n_value", ""))
                if n1 or n2 or n3 or n_val:
                    for txt_val, x_mid, is_bold in [
                        (str(n1) if n1 else "-", (x_pts["n1_left"] + x_pts["n2_left"]) / 2, False),
                        (str(n2) if n2 else "-", (x_pts["n2_left"] + x_pts["n3_left"]) / 2, False),
                        (str(n3) if n3 else "-", (x_pts["n3_left"] + x_pts["n_left"]) / 2, False),
                        (str(n_val) if n_val else "-", (x_pts["n_left"] + x_pts["spt_right"]) / 2, True),
                    ]:
                        fsize = 4.3 if len(txt_val) >= 6 else (5.0 if len(txt_val) >= 4 else (6.0 if is_bold else 5.8))
                        c.setFont("Helvetica-Bold" if is_bold else "Helvetica", fsize)
                        c.drawCentredString(x_mid, y_mid - 2.0, txt_val)

            elif "DS" in stype:
                c.line(x_pts["sample_left"], y_top, x_pts["sample_right"], y_top)
                c.line(x_pts["sample_left"], y_bot, x_pts["sample_right"], y_bot)

            elif "CORE" in stype:
                c.line(x_pts["sample_left"], y_top, x_pts["core_right"], y_top)
                c.line(x_pts["sample_left"], y_bot, x_pts["core_right"], y_bot)

                tcr = s.get("tcr", "")
                scr = s.get("scr", "")
                rqd = s.get("rqd", "")
                if tcr or scr or rqd:
                    c.setFont("Helvetica-Bold", 6.2)
                    c.drawCentredString((x_pts["tcr_left"] + x_pts["scr_left"])/2, y_mid - 2.0, str(tcr) if tcr else "-")
                    c.drawCentredString((x_pts["scr_left"] + x_pts["rqd_left"])/2, y_mid - 2.0, str(scr) if scr else "-")
                    c.drawCentredString((x_pts["rqd_left"] + x_pts["core_right"])/2, y_mid - 2.0, str(rqd) if rqd else "-")

            rem = s.get("remarks", "")
            if rem:
                c.setFont("Helvetica", 5.8)
                c.drawCentredString((x_pts["remarks_left"] + x_pts["remarks_right"])/2, y_mid - 2.0, str(rem))

    def _draw_sample_symbol(self, c: canvas.Canvas, stype: str, cx: float, y_top: float, y_bot: float, y_mid: float):
        c_h = abs(y_top - y_bot)
        if "SPT" in stype:
            c.setFillColor(colors.black)
            c.circle(cx, y_mid, 3.0, fill=1, stroke=0)
        elif "UDS" in stype:
            w = 4.8
            h = max(c_h, 7.5)
            c.setFillColor(COLOR_UDS)
            c.setStrokeColor(colors.HexColor("#502800"))
            c.rect(cx - w/2, y_mid - h/2, w, h, fill=1, stroke=1)
        elif "DS" in stype:
            c.setFillColor(colors.white)
            c.setStrokeColor(colors.black)
            c.setLineWidth(0.8)
            sz = 4.0
            p = c.beginPath()
            p.moveTo(cx, y_mid + sz)
            p.lineTo(cx + sz, y_mid)
            p.lineTo(cx, y_mid - sz)
            p.lineTo(cx - sz, y_mid)
            p.close()
            c.drawPath(p, fill=1, stroke=1)
            c.setFillColor(colors.black)
            p2 = c.beginPath()
            p2.moveTo(cx, y_mid + sz*0.5)
            p2.lineTo(cx + sz*0.5, y_mid)
            p2.lineTo(cx - sz*0.5, y_mid)
            p2.lineTo(cx - sz*0.5, y_mid)
            p2.close()
            c.drawPath(p2, fill=1, stroke=0)
        elif "CORE" in stype:
            w = 6.5
            h = max(c_h, 10.0)
            c.setStrokeColor(COLOR_CORE)
            c.setFillColor(colors.white)
            c.setLineWidth(0.8)
            c.rect(cx - w/2, y_mid - h/2, w, h, fill=0, stroke=1)
            c.setLineWidth(0.5)
            c.line(cx - 1.5, y_mid - h/2, cx - 1.5, y_mid + h/2)
            c.line(cx + 1.5, y_mid - h/2, cx + 1.5, y_mid + h/2)

    def _render_water_level(self, c: canvas.Canvas, top: float, bot: float, start_depth: float, x_pts: dict):
        wl_str = self.data.get("water_level_depth", "")
        if not wl_str:
            return
        try:
            wl_depth = float(wl_str)
        except ValueError:
            return

        page_min = start_depth
        page_max = start_depth + self.depth_per_page

        if page_min <= wl_depth <= page_max:
            grid_h = top - bot
            scale = grid_h / self.depth_per_page
            y_wl = top - ((wl_depth - page_min) * scale)
            cx = (x_pts["wl_left"] + x_pts["desc_left"]) / 2.0
            
            c.setFillColor(COLOR_WATER)
            c.setStrokeColor(COLOR_WATER)
            c.setLineWidth(0.8)
            
            tri = c.beginPath()
            tri.moveTo(cx - 4.5, y_wl + 5.0)
            tri.lineTo(cx + 4.5, y_wl + 5.0)
            tri.lineTo(cx, y_wl)
            tri.close()
            c.drawPath(tri, fill=1, stroke=1)

            c.line(cx - 5.0, y_wl + 7.0, cx + 5.0, y_wl + 7.0)
            c.line(cx - 3.0, y_wl + 9.0, cx + 3.0, y_wl + 9.0)

            c.setFont("Helvetica-Bold", 5.5)
            c.drawCentredString(cx, y_wl - 7.0, f"{wl_depth:.2f} m")

    def _render_termination_summary(self, c: canvas.Canvas, top: float, bot: float, start_depth: float, x_pts: dict):
        grid_h = top - bot
        scale = grid_h / self.depth_per_page
        
        y_term = top - ((self.total_depth - start_depth) * scale)
        y_term = max(y_term, bot + 20.0)

        c.setStrokeColor(colors.black)
        c.setLineWidth(1.2)
        c.line(MARGIN_LEFT, y_term, MARGIN_LEFT + PRINTABLE_WIDTH, y_term)
        c.line(MARGIN_LEFT, y_term - 2.2, MARGIN_LEFT + PRINTABLE_WIDTH, y_term - 2.2)

        samples = self.data.get("samples", [])
        uds_cnt = sum(1 for s in samples if "UDS" in str(s.get("sample_type", s.get("type", ""))).upper())
        spt_cnt = sum(1 for s in samples if "SPT" in str(s.get("sample_type", s.get("type", ""))).upper())
        ds_cnt = sum(1 for s in samples if "DS" in str(s.get("sample_type", s.get("type", ""))).upper())
        core_cnt = sum(1 for s in samples if "CORE" in str(s.get("sample_type", s.get("type", ""))).upper())
        spt_ds_cnt = spt_cnt + ds_cnt
        water_cnt = 1 if self.data.get("water_level_depth") else 0

        summary_h = 16.0
        sum_top = y_term - 4.0
        sum_bot = max(sum_top - summary_h, bot)

        c.setFillColor(COLOR_HEADER_BG)
        c.rect(MARGIN_LEFT, sum_bot, PRINTABLE_WIDTH, (sum_top - sum_bot), fill=1, stroke=1)

        c.setFillColor(colors.black)
        c.setFont("Helvetica-Bold", 6.8)
        term_text = f"*** Borehole Terminated at Depth : {self.total_depth:.2f} m ***  |  Sample Collection Summary:  UDS = {uds_cnt} Nos,  SPT/DS = {spt_ds_cnt} Nos,  Core Run = {core_cnt} Runs,  Water Sample = {water_cnt} Nos"
        c.drawCentredString(MARGIN_LEFT + PRINTABLE_WIDTH / 2.0, sum_bot + 4.5, term_text)

    def _render_footer(self, c: canvas.Canvas, box_x: float, box_y: float, box_w: float, page_num: int, is_last_page: bool):
        if is_last_page:
            footer_total_h = FOOTER_LEGEND_HEIGHT + FOOTER_REMARKS_HEIGHT + FOOTER_SIGNATURE_HEIGHT + FOOTER_STRIP_HEIGHT
        else:
            footer_total_h = FOOTER_LEGEND_HEIGHT + FOOTER_REMARKS_HEIGHT + FOOTER_STRIP_HEIGHT

        leg_top = box_y + footer_total_h
        leg_bot = leg_top - FOOTER_LEGEND_HEIGHT
        
        c.setStrokeColor(COLOR_BORDER)
        c.setLineWidth(0.8)
        c.line(box_x, leg_top, box_x + box_w, leg_top)
        c.line(box_x, leg_bot, box_x + box_w, leg_bot)

        mid_x = box_x + box_w * 0.48
        c.line(mid_x, leg_top, mid_x, leg_bot)

        c.setFillColor(COLOR_HEADER_BG)
        c.rect(box_x, leg_top - 10, (mid_x - box_x), 10, fill=1, stroke=0)
        c.setFillColor(colors.black)
        c.setFont("Helvetica-Bold", 6.8)
        c.drawString(box_x + 5, leg_top - 7.5, "Sample Type / Symbol")
        c.line(box_x, leg_top - 10, mid_x, leg_top - 10)

        leg_items = [
            ("spt", "SPT", "Standard Penetration Test"),
            ("uds", "UDS", "Undisturbed Sample"),
            ("ds", "DS", "Disturbed Sample"),
            ("core", "CORE", "Rock Core Sample"),
        ]
        
        ly = leg_top - 17
        for stype, code, desc in leg_items:
            self._draw_sample_symbol(c, stype, box_x + 16, ly + 2, ly - 2, ly)
            c.setFont("Helvetica-Bold", 6.5)
            c.drawString(box_x + 28, ly - 2.0, code)
            c.setFont("Helvetica", 6.2)
            c.drawString(box_x + 58, ly - 2.0, desc)
            ly -= 8.0

        c.setFillColor(COLOR_HEADER_BG)
        c.rect(mid_x, leg_top - 10, (box_x + box_w - mid_x), 10, fill=1, stroke=0)
        c.setFillColor(colors.black)
        c.setFont("Helvetica-Bold", 6.8)
        c.drawString(mid_x + 6, leg_top - 7.5, "Groundwater Observations")
        c.line(mid_x, leg_top - 10, box_x + box_w, leg_top - 10)

        gw_items = [
            ("Initial Water Level", self.data.get("gw_initial", "8.40 m (06-02-2025)")),
            ("Final Water Level", self.data.get("gw_final", "8.40 m (07-02-2025)")),
            ("Water Observed During Drilling", self.data.get("gw_during", "8.40 m")),
        ]
        
        gy = leg_top - 18
        for label, val in gw_items:
            c.setFont("Helvetica-Bold", 6.5)
            c.drawString(mid_x + 6, gy, label)
            c.drawString(mid_x + 130, gy, ":")
            c.setFont("Helvetica", 6.5)
            c.drawString(mid_x + 136, gy, str(val))
            gy -= 9.0

        rem_top = leg_bot
        rem_bot = rem_top - FOOTER_REMARKS_HEIGHT
        c.line(box_x, rem_bot, box_x + box_w, rem_bot)

        c.setFont("Helvetica-Bold", 6.2)
        c.drawString(box_x + 5, rem_top - 6.5, "Remarks:")
        
        remarks_list = self.data.get("general_remarks", [
            "1.  Borehole logged based on field observation and recovered samples.",
            "2.  SPT carried out at 1.5 m interval or as specified.",
            "3.  Samples preserved and transported to laboratory.",
            "4.  Groundwater level measured after 24 hours of completion of drilling."
        ])

        c.setFont("Helvetica", 5.8)
        ry = rem_top - 12.0
        for rem in remarks_list[:4]:
            c.drawString(box_x + 8, ry, rem)
            ry -= 5.0

        if is_last_page:
            sign_top = rem_bot
            sign_bot = sign_top - FOOTER_SIGNATURE_HEIGHT
            c.line(box_x, sign_bot, box_x + box_w, sign_bot)

            col_w_sign = box_w / 3.0
            c.line(box_x + col_w_sign, sign_top, box_x + col_w_sign, sign_bot)
            c.line(box_x + col_w_sign * 2, sign_top, box_x + col_w_sign * 2, sign_bot)

            log_name = self.data.get('logged_by', 'Mr. Urvish Bhoi') or 'Mr. Urvish Bhoi'
            log_desig = self.data.get('logged_by_desig', 'Site Geotechnical Engineer') or 'Site Geotechnical Engineer'
            log_date = self.data.get('logged_by_date', '07-02-2025') or '07-02-2025'

            chk_name = self.data.get('checked_by', 'R. Patel') or 'R. Patel'
            chk_desig = self.data.get('checked_by_desig', 'Senior Geotechnical Engineer') or 'Senior Geotechnical Engineer'
            chk_date = self.data.get('checked_by_date', '07-02-2025') or '07-02-2025'

            c.setFont("Helvetica-Bold", 6.5)
            c.drawString(box_x + 5, sign_top - 8, "Logged By (Investigation Agency)")
            c.setFont("Helvetica", 6.2)
            c.drawString(box_x + 5, sign_top - 18, f"Name: {log_name}")
            c.drawString(box_x + 5, sign_top - 26, f"Designation: {log_desig}")
            c.drawString(box_x + 5, sign_top - 34, f"Sign & Date: ___________ ({log_date})")

            c.setFont("Helvetica-Bold", 6.5)
            c.drawString(box_x + col_w_sign + 5, sign_top - 8, "Checked By (Investigation Agency)")
            c.setFont("Helvetica", 6.2)
            c.drawString(box_x + col_w_sign + 5, sign_top - 18, f"Name: {chk_name}")
            c.drawString(box_x + col_w_sign + 5, sign_top - 26, f"Designation: {chk_desig}")
            c.drawString(box_x + col_w_sign + 5, sign_top - 34, f"Sign & Date: ___________ ({chk_date})")

            c.setFont("Helvetica-Bold", 6.5)
            c.drawString(box_x + col_w_sign * 2 + 5, sign_top - 8, "Approved / Witnessed By (Client / PMC)")
            c.setFont("Helvetica", 6.2)
            c.drawString(box_x + col_w_sign * 2 + 5, sign_top - 18, "Name: __________________________")
            c.drawString(box_x + col_w_sign * 2 + 5, sign_top - 26, "Designation: _____________________")
            c.drawString(box_x + col_w_sign * 2 + 5, sign_top - 34, "Stamp & Sign: ___________________")

        c.setFont("Helvetica-Bold", 7.5)
        c.drawString(box_x + 6, box_y + 4.0, f"Bore Log No.: {self.data.get('borehole_id', 'BH-13')}")
        
        start_d = (page_num - 1) * self.depth_per_page
        end_d = min(page_num * self.depth_per_page, self.total_depth)
        pg_str = f"Page {page_num} of {self.total_pages}  ({start_d:.2f} - {end_d:.2f} m)"
        c.drawRightString(box_x + box_w - 6, box_y + 4.0, pg_str)
