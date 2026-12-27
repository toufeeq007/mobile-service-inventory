"""Thermal receipt endpoint.

GET /api/jobs/{job_id}/receipt?width=80  -> HTML print template (58mm or 80mm)

Shop details and currency are configurable through environment variables
(SHOP_NAME, SHOP_ADDRESS, SHOP_PHONE, CURRENCY_SYMBOL). Device lock codes are
never printed on customer receipts.
"""

import os
from html import escape

from fastapi import APIRouter, Depends, Query
from fastapi.responses import HTMLResponse
from sqlalchemy.orm import Session, joinedload

from .. import models
from ..auth import get_current_user
from ..database import get_db

router = APIRouter(prefix="/api/jobs", tags=["receipts"])

SHOP_NAME = os.getenv("SHOP_NAME") or "Mobile Service Centre"
SHOP_ADDRESS = os.getenv("SHOP_ADDRESS") or ""
SHOP_PHONE = os.getenv("SHOP_PHONE") or ""
CURRENCY_SYMBOL = os.getenv("CURRENCY_SYMBOL") or "₹"


@router.get("/{job_id}/receipt", response_class=HTMLResponse)
def get_receipt(
    job_id: int,
    width: int = Query(80, description="Receipt width in mm (58 or 80)"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    job = (
        db.query(models.RepairJob)
        .options(
            joinedload(models.RepairJob.job_parts).joinedload(models.JobPart.part),
        )
        .filter(models.RepairJob.id == job_id)
        .first()
    )
    if not job:
        return HTMLResponse(
            content=f"<html><body><h2>Job #{escape(str(job_id))} not found</h2></body></html>",
            status_code=404,
        )

    page_width = "58mm" if width == 58 else "80mm"
    currency = escape(CURRENCY_SYMBOL)
    shop_name = escape(SHOP_NAME)
    contact_parts = [escape(part) for part in (SHOP_ADDRESS, SHOP_PHONE) if part]
    shop_contact_html = "<br>".join(contact_parts)

    balance_due = float((job.total_bill or 0) - (job.advance_paid or 0))
    parts_total = sum(
        float((jp.unit_sell_price or 0) * jp.qty) for jp in job.job_parts
    )

    parts_rows = ""
    for jp in job.job_parts:
        part = jp.part
        part_name = escape(part.name if part else "Part")
        line_total = float((jp.unit_sell_price or 0) * jp.qty)
        unit_price = float(jp.unit_sell_price or 0)
        parts_rows += f"""
        <tr>
            <td class="item-name">{jp.qty}x {part_name}</td>
            <td class="item-qty">{jp.qty}</td>
            <td class="item-price">{currency}{unit_price:.2f}</td>
            <td class="item-total">{currency}{line_total:.2f}</td>
        </tr>
        """

    created_at = (
        job.created_at.strftime("%d-%m-%Y %H:%M") if job.created_at else "-"
    )
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Receipt {escape(job.job_code)}</title>
<style>
    @page {{
        size: {page_width} auto;
        margin: 2mm;
    }}
    * {{ box-sizing: border-box; }}
    body {{
        font-family: 'Courier New', monospace;
        font-size: 12px;
        line-height: 1.3;
        color: #000;
        max-width: {page_width};
        margin: 0 auto;
        padding: 0;
    }}
    .receipt {{
        width: 100%;
        padding: 2mm;
    }}
    .header {{
        text-align: center;
        border-bottom: 2px solid #000;
        padding-bottom: 2mm;
        margin-bottom: 3mm;
    }}
    .shop-name {{
        font-size: 16px;
        font-weight: bold;
        letter-spacing: 1px;
    }}
    .shop-info {{
        font-size: 10px;
        color: #333;
    }}
    .info-row {{
        display: flex;
        justify-content: space-between;
        font-size: 11px;
        margin: 1mm 0;
    }}
    .info-label {{
        font-weight: bold;
    }}
    .divider {{
        border-top: 1px solid #000;
        margin: 2mm 0;
    }}
    .divider-dashed {{
        border-top: 1px dashed #000;
        margin: 1mm 0;
    }}
    table {{
        width: 100%;
        border-collapse: collapse;
        font-size: 11px;
    }}
    th {{
        text-align: left;
        font-weight: bold;
        border-bottom: 1px solid #000;
        padding: 1mm 0;
    }}
    td {{
        padding: 0.5mm 0;
        border-bottom: 1px solid #ddd;
    }}
    .item-name {{ text-align: left; }}
    .item-qty {{ text-align: center; width: 8mm; }}
    .item-price {{ text-align: right; width: 15mm; }}
    .item-total {{ text-align: right; width: 15mm; }}
    .totals {{
        margin-top: 3mm;
        border-top: 2px solid #000;
        padding-top: 2mm;
    }}
    .total-row {{
        display: flex;
        justify-content: space-between;
        font-size: 11px;
        margin: 1mm 0;
    }}
    .total-row.bold {{
        font-weight: bold;
        font-size: 13px;
        border-top: 1px solid #000;
        padding-top: 1mm;
    }}
    .footer {{
        margin-top: 4mm;
        border-top: 1px dashed #000;
        padding-top: 2mm;
        font-size: 9px;
        color: #555;
        text-align: center;
        line-height: 1.4;
    }}
    @media print {{
        body {{ -webkit-print-color-adjust: exact; }}
        .no-print {{ display: none; }}
    }}
</style>
</head>
<body>
<div class="receipt">
    <div class="header">
        <div class="shop-name">{shop_name}</div>
        <div class="shop-info">{shop_contact_html}</div>
    </div>

    <div class="info-row">
        <span><span class="info-label">Ticket:</span> {escape(job.job_code)}</span>
        <span><span class="info-label">Date:</span> {escape(created_at)}</span>
    </div>
    <div class="info-row">
        <span><span class="info-label">Customer:</span> {escape(job.customer_name or "")}</span>
        <span><span class="info-label">Phone:</span> {escape(job.customer_phone or "")}</span>
    </div>
    <div class="info-row">
        <span><span class="info-label">Device:</span> {escape(job.device_brand or "")} {escape(job.device_model or "")}</span>
    </div>
    <div class="info-row">
        <span><span class="info-label">IMEI/Serial:</span> {escape(job.imei_serial or "")}</span>
    </div>
    <div class="info-row">
        <span><span class="info-label">Issue:</span> {escape(job.issue_description or "")}</span>
    </div>

    <div class="divider"></div>

    <table>
        <thead>
            <tr>
                <th class="item-name">Item</th>
                <th class="item-qty">Qty</th>
                <th class="item-price">Rate</th>
                <th class="item-total">Amount</th>
            </tr>
        </thead>
        <tbody>
            {parts_rows}
        </tbody>
    </table>

    <div class="divider-dashed"></div>

    <div class="totals">
        <div class="total-row">
            <span>Parts Total</span>
            <span>{currency}{parts_total:.2f}</span>
        </div>
        <div class="total-row">
            <span>Labor Charge</span>
            <span>{currency}{float(job.labor_charge or 0):.2f}</span>
        </div>
        <div class="total-row bold">
            <span>Total Bill</span>
            <span>{currency}{float(job.total_bill or 0):.2f}</span>
        </div>
        <div class="total-row">
            <span>Advance Paid</span>
            <span>{currency}{float(job.advance_paid or 0):.2f}</span>
        </div>
        <div class="total-row bold">
            <span>Balance Due</span>
            <span>{currency}{balance_due:.2f}</span>
        </div>
    </div>

    <div class="footer">
        <p>Warranty: As per supplier policy. No returns on installed parts.</p>
        <p>Thank you for your business!</p>
        <p>Serviced by: {shop_name}</p>
    </div>
</div>

<script>
    window.onload = function() {{
        window.print();
        setTimeout(function() {{ window.close(); }}, 1000);
    }};
</script>
</body>
</html>"""

    return HTMLResponse(content=html)
