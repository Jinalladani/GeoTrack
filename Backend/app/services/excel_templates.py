"""
Excel Template Generation and Parsing Service for Borehole Log (Samples/SPT/Core) & Strata.
Matches Python Software standard (Samples_template_BH-67.xlsx and Strata_Template_BH-67.xlsx).
"""

import io
import os
import csv
import zipfile
import re
import xml.etree.ElementTree as ET
from typing import List, Dict, Any, Tuple

# Graceful optional imports
try:
    import openpyxl
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
    from openpyxl.utils import get_column_letter
    OPENPYXL_AVAILABLE = True
except ImportError:
    OPENPYXL_AVAILABLE = False

try:
    import pandas as pd
    PANDAS_AVAILABLE = True
except ImportError:
    PANDAS_AVAILABLE = False


def read_xlsx_all_sheets_pure_python(file_bytes: bytes) -> Dict[str, List[List[Any]]]:
    """
    Parses an .xlsx file using only Python built-in standard library (zipfile + xml.etree.ElementTree).
    Returns a dictionary mapping sheet names or file paths to 2D row lists.
    Case-insensitive, supports rich text XML runs and formula strings. Zero pip dependencies!
    """
    result = {}
    try:
        with zipfile.ZipFile(io.BytesIO(file_bytes), 'r') as z:
            name_map = {n.lower(): n for n in z.namelist()}

            # 1. Read shared strings table case-insensitively
            shared_strings = []
            sst_name = name_map.get('xl/sharedstrings.xml')
            if sst_name:
                try:
                    sst_tree = ET.fromstring(z.read(sst_name))
                    for si in sst_tree.findall('{*}si'):
                        text_parts = []
                        for node in si.iter():
                            if node.tag.endswith('t') and node.text:
                                text_parts.append(node.text)
                        shared_strings.append(''.join(text_parts))
                except Exception as sst_err:
                    print(f"Error reading shared strings: {sst_err}")

            # 2. Locate all worksheet XML files case-insensitively
            sheet_files = [n for n in z.namelist() if 'xl/worksheets/' in n.lower() and n.lower().endswith('.xml')]
            if not sheet_files:
                return {}

            def col_letters_to_index(col_str: str) -> int:
                idx = 0
                for ch in col_str.upper():
                    if 'A' <= ch <= 'Z':
                        idx = idx * 26 + (ord(ch) - ord('A') + 1)
                return idx - 1

            for s_path in sorted(sheet_files):
                try:
                    ws_tree = ET.fromstring(z.read(s_path))
                    sheet_data = ws_tree.find('{*}sheetData')
                    if sheet_data is None:
                        continue

                    rows_out = []
                    for row in sheet_data.findall('{*}row'):
                        cell_dict = {}
                        max_c = 0
                        curr_col = 0
                        for c in row.findall('{*}c'):
                            ref = c.attrib.get('r', '')
                            m = re.match(r'([A-Za-z]+)', ref)
                            if m:
                                c_idx = col_letters_to_index(m.group(1))
                                curr_col = c_idx
                            else:
                                c_idx = curr_col

                            max_c = max(max_c, c_idx)
                            curr_col += 1

                            c_type = c.attrib.get('t', '')
                            v_elem = c.find('{*}v')
                            val = ''

                            if c_type == 's' and v_elem is not None and v_elem.text:
                                try:
                                    s_idx = int(v_elem.text)
                                    if 0 <= s_idx < len(shared_strings):
                                        val = shared_strings[s_idx]
                                except (ValueError, TypeError):
                                    val = v_elem.text
                            elif c_type == 'inlineStr':
                                t_parts = [t.text or '' for t in c.findall('.//{*}t')]
                                val = ''.join(t_parts)
                            elif v_elem is not None and v_elem.text is not None:
                                val = v_elem.text

                            cell_dict[c_idx] = str(val).strip()

                        if cell_dict:
                            row_arr = [cell_dict.get(i, '') for i in range(max_c + 1)]
                            rows_out.append(row_arr)

                    if rows_out:
                        result[s_path] = rows_out
                except Exception as ws_err:
                    print(f"Error reading worksheet {s_path}: {ws_err}")

        return result
    except Exception as e:
        print(f"Pure python XLSX parser error: {e}")
        return {}


def generate_samples_template_xlsx(borehole_no: str = "BH") -> Tuple[bytes, str]:
    """
    Generates styled .xlsx template for Samples/SPT/Core matching Samples_template_BH-67.xlsx.
    """
    filename = f"Samples_template_{borehole_no}.xlsx"

    # 1. First check for the user's exact template file on disk
    disk_paths = [
        os.path.join(os.path.dirname(__file__), "..", "..", "static", "templates", "samples_template.xlsx"),
        os.path.join(os.getcwd(), "static", "templates", "samples_template.xlsx"),
    ]
    for p in disk_paths:
        if os.path.exists(p):
            try:
                with open(p, "rb") as f:
                    return f.read(), filename
            except Exception:
                pass

    # 2. Generate dynamically if openpyxl is available
    if OPENPYXL_AVAILABLE:
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Samples_SPT_Core"

        headers = [
            "From Depth (m)",
            "To Depth (m)",
            "Sample Type",
            "Sample ID",
            "N1 (0-15cm)",
            "N2 (15-30cm)",
            "N3 (30-45cm)",
            "N (N2+N3)",
            "TCR (%)",
            "SCR (%)",
            "RQD (%)",
            "Sample Remarks"
        ]
        ws.append(headers)

        sample_rows = [
            [0.50, 0.95, "UDS", f"UDS/{borehole_no}/01", "", "", "", "", "", "", "", "Undisturbed soil sample"],
            [1.50, 1.95, "SPT", f"SPT-01", 4, 7, 9, 16, "", "", "", "Medium dense sand"],
            [3.00, 3.45, "UDS", f"UDS/{borehole_no}/02", "", "", "", "", "", "", "", "Undisturbed sample"],
            [4.50, 4.95, "SPT", f"SPT-02", 6, 11, 14, 25, "", "", "", "Dense silty sand"],
            [6.00, 6.45, "DS", f"DS-01", "", "", "", "", "", "", "", "Disturbed sample"],
            [28.00, 30.00, "CORE", f"CR-01", "", "", "", "", 85, 60, 45, "Jointed core fragments"],
            [30.00, 31.50, "CORE", f"CR-02", "", "", "", "", 92, 75, 65, "Sound core recovered"]
        ]
        for row in sample_rows:
            ws.append(row)

        navy_fill = PatternFill(start_color="0B1B3D", end_color="0B1B3D", fill_type="solid")
        header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
        data_font = Font(name="Calibri", size=10)
        thin_border_side = Side(border_style="thin", color="D0D5DD")
        cell_border = Border(left=thin_border_side, right=thin_border_side, top=thin_border_side, bottom=thin_border_side)

        ws.row_dimensions[1].height = 28
        for col_idx, header in enumerate(headers, 1):
            cell = ws.cell(row=1, column=col_idx)
            cell.fill = navy_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            cell.border = cell_border

        for row_idx in range(2, len(sample_rows) + 2):
            ws.row_dimensions[row_idx].height = 22
            for col_idx in range(1, len(headers) + 1):
                cell = ws.cell(row=row_idx, column=col_idx)
                cell.font = data_font
                cell.border = cell_border
                if col_idx in [1, 2]:
                    cell.alignment = Alignment(horizontal="center", vertical="center")
                    cell.number_format = "0.00"
                elif col_idx in [3, 4, 5, 6, 7, 8, 9, 10, 11]:
                    cell.alignment = Alignment(horizontal="center", vertical="center")
                else:
                    cell.alignment = Alignment(horizontal="left", vertical="center")

        col_widths = {1: 16, 2: 16, 3: 14, 4: 16, 5: 14, 6: 14, 7: 14, 8: 14, 9: 12, 10: 12, 11: 12, 12: 30}
        for col_idx, width in col_widths.items():
            ws.column_dimensions[get_column_letter(col_idx)].width = width

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        return buf.getvalue(), filename

    # 3. Fallback: CSV formatted bytes
    csv_text = (
        "\uFEFF"
        "From Depth (m),To Depth (m),Sample Type,Sample ID,N1 (0-15cm),N2 (15-30cm),N3 (30-45cm),N (N2+N3),TCR (%),SCR (%),RQD (%),Sample Remarks\n"
        f"0.50,0.95,UDS,UDS/{borehole_no}/01,,,,,,,,Undisturbed soil sample\n"
        "1.50,1.95,SPT,SPT-01,4,7,9,16,,,,Medium dense sand\n"
        f"3.00,3.45,UDS,UDS/{borehole_no}/02,,,,,,,,Undisturbed sample\n"
        "4.50,4.95,SPT,SPT-02,6,11,14,25,,,,Dense silty sand\n"
        "6.00,6.45,DS,DS-01,,,,,,,,Disturbed sample\n"
        "28.00,30.00,CORE,CR-01,,,,,85,60,45,Jointed core fragments\n"
        "30.00,31.50,CORE,CR-02,,,,,92,75,65,Sound core recovered\n"
    )
    return csv_text.encode("utf-8"), f"Samples_template_{borehole_no}.csv"


def generate_strata_template_xlsx(borehole_no: str = "BH") -> Tuple[bytes, str]:
    """
    Generates styled .xlsx template for Strata matching Strata_Template_BH-67.xlsx.
    """
    filename = f"Strata_Template_{borehole_no}.xlsx"

    # 1. First check for the user's exact template file on disk
    disk_paths = [
        os.path.join(os.path.dirname(__file__), "..", "..", "static", "templates", "strata_template.xlsx"),
        os.path.join(os.getcwd(), "static", "templates", "strata_template.xlsx"),
    ]
    for p in disk_paths:
        if os.path.exists(p):
            try:
                with open(p, "rb") as f:
                    return f.read(), filename
            except Exception:
                pass

    # 2. Generate dynamically if openpyxl is available
    if OPENPYXL_AVAILABLE:
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Strata"

        headers = [
            "From Depth (m)",
            "To Depth (m)",
            "Stratum Title",
            "Geotechnical Description",
            "Stratum Remarks"
        ]
        ws.append(headers)

        sample_rows = [
            [0.00, 1.20, "FILL", "Brown, sandy SILT with gravel and construction debris.", ""],
            [1.20, 4.50, "Silty SAND", "Brownish yellow, medium dense, fine to medium grained silty SAND with occasional fine gravel, moist.", "Medium dense"],
            [4.50, 8.00, "Clayey SILT", "Greyish brown, stiff, low plasticity clayey SILT with occasional fine sand, moist.", "Stiff"]
        ]
        for row in sample_rows:
            ws.append(row)

        navy_fill = PatternFill(start_color="0B1B3D", end_color="0B1B3D", fill_type="solid")
        header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
        data_font = Font(name="Calibri", size=10)
        thin_border_side = Side(border_style="thin", color="D0D5DD")
        cell_border = Border(left=thin_border_side, right=thin_border_side, top=thin_border_side, bottom=thin_border_side)

        ws.row_dimensions[1].height = 28
        for col_idx, header in enumerate(headers, 1):
            cell = ws.cell(row=1, column=col_idx)
            cell.fill = navy_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            cell.border = cell_border

        for row_idx in range(2, len(sample_rows) + 2):
            ws.row_dimensions[row_idx].height = 24
            for col_idx in range(1, len(headers) + 1):
                cell = ws.cell(row=row_idx, column=col_idx)
                cell.font = data_font
                cell.border = cell_border
                if col_idx in [1, 2]:
                    cell.alignment = Alignment(horizontal="center", vertical="center")
                    cell.number_format = "0.00"
                elif col_idx in [3, 5]:
                    cell.alignment = Alignment(horizontal="left", vertical="center")
                else:
                    cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)

        col_widths = {1: 18, 2: 18, 3: 28, 4: 65, 5: 25}
        for col_idx, width in col_widths.items():
            ws.column_dimensions[get_column_letter(col_idx)].width = width

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        return buf.getvalue(), filename

    # 3. Fallback: CSV formatted bytes
    csv_text = (
        "\uFEFF"
        "From Depth (m),To Depth (m),Stratum Title,Geotechnical Description,Stratum Remarks\n"
        "0.00,1.20,FILL,\"Brown, sandy SILT with gravel and construction debris.\",\n"
        "1.20,4.50,Silty SAND,\"Brownish yellow, medium dense, fine to medium grained silty SAND with occasional fine gravel, moist.\",Medium dense\n"
        "4.50,8.00,Clayey SILT,\"Greyish brown, stiff, low plasticity clayey SILT with occasional fine sand, moist.\",Stiff\n"
    )
    return csv_text.encode("utf-8"), f"Strata_Template_{borehole_no}.csv"


def _to_float(val: Any) -> Any:
    if val is None:
        return None
    s = str(val).strip()
    if not s or s.lower() in ["nan", "none", "-", "null", "nil", "n/a", "na"]:
        return None
    cleaned = re.sub(r'[a-zA-Z\s]', '', s)
    cleaned = cleaned.replace(',', '.')
    try:
        return float(cleaned)
    except Exception:
        return None


def _clean_str(val: Any) -> str:
    if val is None:
        return ""
    v = str(val).strip()
    if v.lower() in ["nan", "none", "-", "null", "nil", "n/a", "na"]:
        return ""
    try:
        f = float(v)
        if f.is_integer():
            return str(int(f))
        return str(round(f, 2))
    except Exception:
        pass
    return v


def _normalize_key(k: Any) -> str:
    s = str(k).lower().strip()
    s = re.sub(r'[\(\)\[\]\{\}\%\,\.\:\;\_\-\/\\]', ' ', s)
    return ' '.join(s.split())


def _score_sample_header_row(row: List[Any]) -> int:
    score = 0
    clean_cells = [_normalize_key(c) for c in row if c is not None]
    joined = " " + " ".join(clean_cells) + " "

    if " from " in joined:
        score += 3
    if " to " in joined:
        score += 3
    if " depth " in joined:
        score += 2
    if " sample " in joined:
        score += 2
    if " type " in joined:
        score += 1
    if " n1 " in joined or " 0 15 " in joined:
        score += 2
    if " n2 " in joined or " 15 30 " in joined:
        score += 2
    if " n3 " in joined or " 30 45 " in joined:
        score += 2
    if " spt " in joined:
        score += 2
    if " tcr " in joined:
        score += 2
    if " scr " in joined:
        score += 2
    if " rqd " in joined:
        score += 2
    if " remark " in joined or " description " in joined or " lithology " in joined:
        score += 1

    return score


def _score_strata_header_row(row: List[Any]) -> int:
    score = 0
    clean_cells = [_normalize_key(c) for c in row if c is not None]
    joined = " " + " ".join(clean_cells) + " "

    if " from " in joined:
        score += 3
    if " to " in joined:
        score += 3
    if " depth " in joined:
        score += 2
    if any(w in joined for w in [" stratum ", " strata ", " layer ", " soil ", " rock ", " title ", " classification ", " consistency "]):
        score += 3
    if any(w in joined for w in [" description ", " lithology ", " visual ", " geotechnical ", " desc "]):
        score += 3
    if any(w in joined for w in [" remark ", " remarks ", " notes ", " comment "]):
        score += 1

    return score


def _extract_sample_records_from_sheet_rows(rows: List[List[Any]]) -> List[Dict[str, Any]]:
    if not rows or len(rows) < 1:
        return []

    # 1. Look for the best header row in the first 25 rows
    best_score = 0
    best_header_idx = -1

    for idx in range(min(25, len(rows))):
        r = rows[idx]
        if not r or not any(c is not None and str(c).strip() for c in r):
            continue
        score = _score_sample_header_row(r)
        if score > best_score:
            best_score = score
            best_header_idx = idx

    if best_header_idx >= 0 and best_score >= 3:
        headers = [str(c or "").strip() for c in rows[best_header_idx]]
        data_start_idx = best_header_idx + 1

        # Check for sub-header row (e.g. 0-15cm, 15-30cm, from, to)
        if data_start_idx < len(rows):
            next_row = rows[data_start_idx]
            sub_score = _score_sample_header_row(next_row)
            has_subheaders = any(any(w in _normalize_key(c) for w in ["0 15", "15 30", "30 45", "cm", "m", "blows", "recovery", "from", "to"]) for c in next_row if c is not None)
            if has_subheaders:
                combined_headers = []
                for i in range(len(headers)):
                    h1 = headers[i]
                    h2 = str(next_row[i] or "").strip() if i < len(next_row) else ""
                    combined = f"{h1} {h2}".strip() if (h1 or h2) else f"col_{i}"
                    combined_headers.append(combined)
                headers = combined_headers
                data_start_idx += 1

        dict_rows = []
        for r in rows[data_start_idx:]:
            if not r or not any(c is not None and str(c).strip() for c in r):
                continue
            row_dict = {}
            for i, h in enumerate(headers):
                if h:
                    row_dict[h] = r[i] if i < len(r) else None
            dict_rows.append(row_dict)

        res = _normalize_samples_dicts(dict_rows)
        if res:
            return res

    # 2. Positional fallback: if col 0 has numeric depth
    pos_dict_rows = []
    for r in rows:
        if not r or len(r) < 2:
            continue
        c0 = _to_float(r[0])
        if c0 is not None:
            pos_dict_rows.append({
                "from_depth": r[0],
                "to_depth": r[1] if len(r) > 1 else None,
                "sample_type": r[2] if len(r) > 2 else None,
                "sample_id": r[3] if len(r) > 3 else None,
                "n1": r[4] if len(r) > 4 else None,
                "n2": r[5] if len(r) > 5 else None,
                "n3": r[6] if len(r) > 6 else None,
                "n_val": r[7] if len(r) > 7 else None,
                "tcr": r[8] if len(r) > 8 else None,
                "scr": r[9] if len(r) > 9 else None,
                "rqd": r[10] if len(r) > 10 else None,
                "remarks": r[11] if len(r) > 11 else None
            })

    if pos_dict_rows:
        return _normalize_samples_dicts(pos_dict_rows)

    return []


def _extract_strata_records_from_sheet_rows(rows: List[List[Any]]) -> List[Dict[str, Any]]:
    if not rows or len(rows) < 1:
        return []

    best_score = 0
    best_header_idx = -1

    for idx in range(min(25, len(rows))):
        r = rows[idx]
        if not r or not any(c is not None and str(c).strip() for c in r):
            continue
        score = _score_strata_header_row(r)
        if score > best_score:
            best_score = score
            best_header_idx = idx

    if best_header_idx >= 0 and best_score >= 3:
        headers = [str(c or "").strip() for c in rows[best_header_idx]]
        data_start_idx = best_header_idx + 1

        # Check for sub-header row (e.g. from, to, desc, depth, m, strata, layer)
        if data_start_idx < len(rows):
            next_row = rows[data_start_idx]
            has_subheaders = any(any(w in _normalize_key(c) for w in ["m", "from", "to", "desc", "depth", "remark", "strata", "layer", "consistency"]) for c in next_row if c is not None)
            if has_subheaders:
                combined_headers = []
                for i in range(len(headers)):
                    h1 = headers[i]
                    h2 = str(next_row[i] or "").strip() if i < len(next_row) else ""
                    combined = f"{h1} {h2}".strip() if (h1 or h2) else f"col_{i}"
                    combined_headers.append(combined)
                headers = combined_headers
                data_start_idx += 1

        dict_rows = []
        for r in rows[data_start_idx:]:
            if not r or not any(c is not None and str(c).strip() for c in r):
                continue
            row_dict = {}
            for i, h in enumerate(headers):
                if h:
                    row_dict[h] = r[i] if i < len(r) else None
            dict_rows.append(row_dict)

        res = _normalize_strata_dicts(dict_rows)
        if res:
            return res

    pos_dict_rows = []
    for r in rows:
        if not r or len(r) < 2:
            continue
        c0 = _to_float(r[0])
        if c0 is not None:
            pos_dict_rows.append({
                "from_depth": r[0],
                "to_depth": r[1] if len(r) > 1 else None,
                "title": r[2] if len(r) > 2 else None,
                "description": r[3] if len(r) > 3 else (r[2] if len(r) > 2 else None),
                "remarks": r[4] if len(r) > 4 else None
            })

    if pos_dict_rows:
        return _normalize_strata_dicts(pos_dict_rows)

    return []


def parse_samples_file(file_bytes: bytes, filename: str) -> List[Dict[str, Any]]:
    """
    Parses an uploaded file (.xlsx, .xls, .csv) into structured Samples/SPT/Core records.
    Directly compatible with user template Samples_template_BH-67.xlsx and custom borehole logs.
    """
    fname_lower = filename.lower()

    if fname_lower.endswith((".xlsx", ".xls")):
        # 1. Try with openpyxl if available
        if OPENPYXL_AVAILABLE:
            try:
                wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
                # Prioritize sheets with relevant names
                sheet_names = sorted(
                    wb.sheetnames,
                    key=lambda s: 0 if any(k in s.lower() for k in ["sample", "spt", "core", "log", "bh"]) else 1
                )
                for s_name in sheet_names:
                    ws = wb[s_name]
                    sheet_rows = list(ws.iter_rows(values_only=True))
                    raw_rows = [[c for c in r] for r in sheet_rows if r and any(c is not None and str(c).strip() for c in r)]
                    records = _extract_sample_records_from_sheet_rows(raw_rows)
                    if records:
                        return records
            except Exception as e:
                print(f"Openpyxl read error: {e}")

        # 2. Try with pandas if available
        if PANDAS_AVAILABLE:
            try:
                xl = pd.ExcelFile(io.BytesIO(file_bytes))
                sheet_names = sorted(
                    xl.sheet_names,
                    key=lambda s: 0 if any(k in s.lower() for k in ["sample", "spt", "core", "log", "bh"]) else 1
                )
                for s_name in sheet_names:
                    df = xl.parse(s_name, header=None)
                    raw_rows = df.values.tolist()
                    records = _extract_sample_records_from_sheet_rows(raw_rows)
                    if records:
                        return records
            except Exception as e:
                print(f"Pandas read error: {e}")

        # 3. Pure Python built-in standard library XLSX reader (100% reliable, zero pip dependencies)
        sheet_dict = read_xlsx_all_sheets_pure_python(file_bytes)
        for s_path, raw_rows in sheet_dict.items():
            records = _extract_sample_records_from_sheet_rows(raw_rows)
            if records:
                return records

    # 4. CSV Fallback
    try:
        text = file_bytes.decode("utf-8-sig", errors="replace")
    except Exception:
        text = file_bytes.decode("latin-1", errors="replace")

    csv_reader = csv.reader(io.StringIO(text))
    raw_rows = list(csv_reader)
    if raw_rows:
        return _extract_sample_records_from_sheet_rows(raw_rows)

    return []


def _normalize_samples_dicts(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    records = []
    for r in rows:
        col_map = {}
        for k, v in r.items():
            if not k:
                continue
            clean_k = _normalize_key(k)

            # Direct key priority
            if k in ["from_depth", "to_depth", "sample_type", "sample_id", "n1", "n2", "n3", "n_val", "tcr", "scr", "rqd", "remarks"]:
                col_map[k] = v
                continue

            # 1. From Depth
            if any(clean_k == x or clean_k.startswith(x + " ") or clean_k.endswith(" " + x) for x in ["from", "from depth", "depth from", "start depth", "start", "from m", "from d"]) or "depth from" in clean_k or ("from" in clean_k and "depth" in clean_k):
                if "to" not in clean_k:
                    col_map["from_depth"] = v

            # 2. To Depth
            elif any(clean_k == x or clean_k.startswith(x + " ") or clean_k.endswith(" " + x) for x in ["to", "to depth", "depth to", "end depth", "end", "to m", "to d"]) or "depth to" in clean_k or ("to" in clean_k and "depth" in clean_k):
                col_map["to_depth"] = v

            # 3. Sample Type
            elif clean_k in ["sample type", "sampletype", "type of sample", "sampler type", "type", "sample"]:
                col_map["sample_type"] = v

            # 4. Sample ID / No
            elif clean_k in ["sample id", "sampleid", "sample no", "sample no.", "sample number", "sample code", "samplecode", "id", "sample"]:
                if "type" not in clean_k:
                    col_map["sample_id"] = v

            # 5. N1
            elif clean_k in ["n1", "n 1", "0 15", "0 15cm", "0 15 cm", "first 15cm", "initial seating", "seating"] or "n1 0 15" in clean_k or clean_k.startswith("n1"):
                col_map["n1"] = v

            # 6. N2
            elif clean_k in ["n2", "n 2", "15 30", "15 30cm", "15 30 cm", "second 15cm"] or "n2 15 30" in clean_k or clean_k.startswith("n2"):
                col_map["n2"] = v

            # 7. N3
            elif clean_k in ["n3", "n 3", "30 45", "30 45cm", "30 45 cm", "third 15cm"] or "n3 30 45" in clean_k or clean_k.startswith("n3"):
                col_map["n3"] = v

            # 8. N (Total / Observed)
            elif clean_k in ["n", "n val", "n value", "spt n", "spt n value", "total n", "observed n", "corrected n", "n n2 n3", "blows"] or ("spt" in clean_k and "n" in clean_k and "n1" not in clean_k and "n2" not in clean_k and "n3" not in clean_k):
                col_map["n_val"] = v

            # 9. TCR
            elif clean_k in ["tcr", "total core recovery", "core recovery", "recovery"] or "tcr" in clean_k:
                col_map["tcr"] = v

            # 10. SCR
            elif clean_k in ["scr", "solid core recovery"] or "scr" in clean_k:
                col_map["scr"] = v

            # 11. RQD
            elif clean_k in ["rqd", "rock quality designation", "rock quality"] or "rqd" in clean_k:
                col_map["rqd"] = v

            # 12. Remarks / Soil Description
            elif any(w in clean_k for w in ["remark", "description", "lithology", "strata", "soil", "rock", "comment", "note"]):
                col_map["remarks"] = v

        from_d = _to_float(col_map.get("from_depth"))
        if from_d is None:
            continue

        to_d = _to_float(col_map.get("to_depth"))

        raw_type = str(col_map.get("sample_type") or "").strip().upper()
        if any(w in raw_type for w in ["CORE", "CR", "ROCK", "RC"]):
            stype = "RC"
        elif "UDS" in raw_type:
            stype = "UDS"
        elif "DS" in raw_type:
            stype = "DS"
        elif "DCPT" in raw_type or "CPT" in raw_type:
            stype = "DCPT"
        else:
            if col_map.get("tcr") or col_map.get("rqd") or col_map.get("scr"):
                stype = "RC"
            elif col_map.get("n1") or col_map.get("n2") or col_map.get("n3") or col_map.get("n_val"):
                stype = "SPT"
            elif "uds" in str(col_map.get("sample_id") or "").lower():
                stype = "UDS"
            elif "cr" in str(col_map.get("sample_id") or "").lower() or "rc" in str(col_map.get("sample_id") or "").lower():
                stype = "RC"
            else:
                stype = "SPT"

        if to_d is None or to_d <= from_d:
            if stype in ["SPT", "UDS"]:
                to_d = round(from_d + 0.45, 2)
            else:
                to_d = round(from_d + 1.50, 2)

        n1_val = _clean_str(col_map.get("n1"))
        n2_val = _clean_str(col_map.get("n2"))
        n3_val = _clean_str(col_map.get("n3"))
        n_val = _clean_str(col_map.get("n_val"))

        # Calculate N = N2 + N3 if total N is missing but N2 and N3 are present
        if not n_val and n2_val.isdigit() and n3_val.isdigit():
            n_val = str(int(n2_val) + int(n3_val))

        records.append({
            "from_depth": round(from_d, 2),
            "to_depth": round(to_d, 2),
            "sample_type": stype,
            "sample_id": _clean_str(col_map.get("sample_id")),
            "n1": n1_val or "-",
            "n2": n2_val or "-",
            "n3": n3_val or "-",
            "n_val": n_val or "-",
            "tcr": _clean_str(col_map.get("tcr")) or "-",
            "scr": _clean_str(col_map.get("scr")) or "-",
            "rqd": _clean_str(col_map.get("rqd")) or "-",
            "remarks": _clean_str(col_map.get("remarks"))
        })

    return records


def parse_strata_file(file_bytes: bytes, filename: str) -> List[Dict[str, Any]]:
    """
    Parses an uploaded file (.xlsx, .xls, .csv) into structured Strata records.
    Directly compatible with user template Strata_Template_BH-67.xlsx.
    """
    fname_lower = filename.lower()

    if fname_lower.endswith((".xlsx", ".xls")):
        if OPENPYXL_AVAILABLE:
            try:
                wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
                sheet_names = sorted(
                    wb.sheetnames,
                    key=lambda s: 0 if any(k in s.lower() for k in ["strata", "soil", "rock", "lithology"]) else 1
                )
                for s_name in sheet_names:
                    ws = wb[s_name]
                    sheet_rows = list(ws.iter_rows(values_only=True))
                    raw_rows = [[c for c in r] for r in sheet_rows if r and any(c is not None and str(c).strip() for c in r)]
                    records = _extract_strata_records_from_sheet_rows(raw_rows)
                    if records:
                        return records
            except Exception as e:
                print(f"Openpyxl strata read error: {e}")

        if PANDAS_AVAILABLE:
            try:
                xl = pd.ExcelFile(io.BytesIO(file_bytes))
                for s_name in xl.sheet_names:
                    df = xl.parse(s_name, header=None)
                    raw_rows = df.values.tolist()
                    records = _extract_strata_records_from_sheet_rows(raw_rows)
                    if records:
                        return records
            except Exception as e:
                print(f"Pandas strata read error: {e}")

        sheet_dict = read_xlsx_all_sheets_pure_python(file_bytes)
        for s_path, raw_rows in sheet_dict.items():
            records = _extract_strata_records_from_sheet_rows(raw_rows)
            if records:
                return records

    try:
        text = file_bytes.decode("utf-8-sig", errors="replace")
    except Exception:
        text = file_bytes.decode("latin-1", errors="replace")

    csv_reader = csv.reader(io.StringIO(text))
    raw_rows = list(csv_reader)
    if raw_rows:
        return _extract_strata_records_from_sheet_rows(raw_rows)

    return []


def _normalize_strata_dicts(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    records = []
    for r in rows:
        col_map = {}
        for k, v in r.items():
            if not k:
                continue
            clean_k = _normalize_key(k)

            if k in ["from_depth", "to_depth", "title", "description", "remarks"]:
                col_map[k] = v
                continue

            # 1. From Depth
            if any(clean_k == x or clean_k.startswith(x + " ") or clean_k.endswith(" " + x) for x in ["from", "from depth", "depth from", "start depth", "start", "from m", "from d", "top depth"]) or "depth from" in clean_k or ("from" in clean_k and "depth" in clean_k):
                if "to" not in clean_k:
                    col_map["from_depth"] = v

            # 2. To Depth
            elif any(clean_k == x or clean_k.startswith(x + " ") or clean_k.endswith(" " + x) for x in ["to", "to depth", "depth to", "end depth", "end", "to m", "to d", "bottom depth"]) or "depth to" in clean_k or ("to" in clean_k and "depth" in clean_k):
                col_map["to_depth"] = v

            # 3. Stratum Title / Soil Type / Layer / Consistency / Classification
            elif any(clean_k == x for x in ["stratum title", "title", "stratum", "strata title", "strata", "soil type", "rock type", "layer", "soil rock", "soil rock stratification", "consistency density", "consistency", "density", "classification", "type"]):
                col_map["title"] = v

            # 4. Description / Lithology
            elif any(w in clean_k for w in ["geotechnical description", "description", "soil description", "strata description", "desc", "lithology", "visual description", "stratum description", "rock description"]):
                col_map["description"] = v

            # 5. Remarks
            elif any(w in clean_k for w in ["stratum remarks", "remarks", "remark", "notes", "strata remarks", "comments", "comment"]):
                col_map["remarks"] = v

        from_d = _to_float(col_map.get("from_depth"))
        if from_d is None:
            continue

        to_d = _to_float(col_map.get("to_depth"))
        if to_d is None or to_d <= from_d:
            to_d = round(from_d + 1.50, 2)

        title_val = _clean_str(col_map.get("title"))
        desc_val = _clean_str(col_map.get("description"))
        if not desc_val and title_val:
            desc_val = title_val
        elif not title_val and desc_val:
            first_clause = desc_val.split(',')[0].split('.')[0][:50].strip()
            title_val = first_clause if first_clause else "Strata layer"

        records.append({
            "from_depth": round(from_d, 2),
            "to_depth": round(to_d, 2),
            "title": title_val or "Strata layer",
            "description": desc_val or title_val or "Strata layer",
            "remarks": _clean_str(col_map.get("remarks"))
        })

    return records
