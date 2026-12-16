from datetime import datetime, date, time, timedelta, timezone
from decimal import Decimal, InvalidOperation
from flask import Blueprint, request, jsonify
from sqlalchemy import func

from models import (
    db,
    Customer,
    Sale,
    Payment,
    DailyStock,
    get_walk_in_customer,
    WALK_IN_NAME,
    iso_utc,
    money,
    TWO_PLACES,
)

bp = Blueprint("api", __name__, url_prefix="/api")

ZERO = Decimal("0.00")


# ---------- helpers ----------
def _parse_decimal(value, field):
    try:
        d = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise ValueError(f"{field} must be a number")
    if not d.is_finite():
        raise ValueError(f"{field} must be a number")
    return d.quantize(TWO_PLACES)


def _parse_datetime(value, field):
    """Parse ISO 8601 into a naive UTC datetime (accepts a trailing Z or offset)."""
    if not value:
        return None
    try:
        text = str(value).strip()
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        dt = datetime.fromisoformat(text)
    except ValueError:
        raise ValueError(f"{field} must be ISO 8601 (e.g. 2024-01-15T10:30:00Z)")
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _parse_date(value, field):
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise ValueError(f"{field} must be YYYY-MM-DD")


def _tz_offset():
    """Browser's Date#getTimezoneOffset() in minutes (e.g. -180 for UTC+3)."""
    raw = request.args.get("tz_offset", "0")
    try:
        offset = int(raw)
    except ValueError:
        raise ValueError("tz_offset must be an integer number of minutes")
    if not -14 * 60 <= offset <= 14 * 60:
        raise ValueError("tz_offset out of range")
    return offset


def _local_day_bounds(day, tz_offset):
    """UTC [start, end) for a local calendar day."""
    start = datetime.combine(day, time.min) + timedelta(minutes=tz_offset)
    return start, start + timedelta(days=1)


def _customer_rows():
    """Per-customer totals. Subqueries avoid double-counting across sales/payments."""
    sales_sq = (
        db.session.query(
            Sale.customer_id.label("cid"),
            func.sum(Sale.liters).label("liters"),
            func.sum(func.round(Sale.liters * Sale.price_per_liter, 2)).label("billed"),
            func.sum(Sale.amount_paid).label("paid_at_sale"),
            func.max(Sale.sold_at).label("last_purchase"),
        )
        .group_by(Sale.customer_id)
        .subquery()
    )
    pay_sq = (
        db.session.query(
            Payment.customer_id.label("cid"),
            func.sum(Payment.amount).label("payments"),
        )
        .group_by(Payment.customer_id)
        .subquery()
    )
    rows = (
        db.session.query(
            Customer,
            func.coalesce(sales_sq.c.liters, 0),
            func.coalesce(sales_sq.c.billed, 0),
            func.coalesce(sales_sq.c.paid_at_sale, 0),
            func.coalesce(pay_sq.c.payments, 0),
            sales_sq.c.last_purchase,
        )
        .outerjoin(sales_sq, sales_sq.c.cid == Customer.id)
        .outerjoin(pay_sq, pay_sq.c.cid == Customer.id)
        .order_by(Customer.name)
        .all()
    )

    result = []
    for c, liters, billed, paid_at_sale, payments, last_purchase in rows:
        billed = Decimal(str(billed))
        total_paid = Decimal(str(paid_at_sale)) + Decimal(str(payments))
        balance = max(billed - total_paid, ZERO)
        result.append(
            {
                **c.to_dict(),
                "total_liters": round(float(liters), 2),
                "total_billed": money(billed),
                "total_paid": money(total_paid),
                "balance": money(balance),
                "last_purchase": iso_utc(last_purchase),
            }
        )
    return result


def _customer_balance(customer_id):
    for row in _customer_rows():
        if row["id"] == customer_id:
            return Decimal(str(row["balance"]))
    return ZERO


# ---------- customers ----------
@bp.post("/customers")
def create_customer():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        return jsonify(error="name is required"), 400
    if len(name) > 120:
        return jsonify(error="name is too long"), 400
    if name.lower() == WALK_IN_NAME.lower():
        return jsonify(error="that name is reserved"), 400

    phone = (data.get("phone") or "").strip() or None
    c = Customer(name=name, phone=phone)
    db.session.add(c)
    db.session.commit()
    return jsonify({**c.to_dict(), "total_liters": 0, "total_billed": 0,
                    "total_paid": 0, "balance": 0, "last_purchase": None}), 201


@bp.delete("/customers/<int:customer_id>")
def delete_customer(customer_id):
    c = db.session.get(Customer, customer_id)
    if not c:
        return jsonify(error="customer not found"), 404
    if c.is_walk_in:
        return jsonify(error="the walk-in customer cannot be deleted"), 400
    db.session.delete(c)
    db.session.commit()
    return jsonify(deleted=True, id=customer_id), 200


@bp.get("/customers")
def list_customers():
    get_walk_in_customer()
    return jsonify(_customer_rows())


@bp.post("/customers/<int:customer_id>/payments")
def create_payment(customer_id):
    c = db.session.get(Customer, customer_id)
    if not c:
        return jsonify(error="customer not found"), 404

    data = request.get_json(silent=True) or {}
    try:
        amount = _parse_decimal(data.get("amount"), "amount")
    except ValueError as e:
        return jsonify(error=str(e)), 400
    if amount <= 0:
        return jsonify(error="amount must be greater than 0"), 400

    balance = _customer_balance(customer_id)
    if balance <= 0:
        return jsonify(error=f"{c.name} has no unpaid balance"), 400
    if amount > balance:
        return jsonify(error=f"amount exceeds unpaid balance of KES {balance:,.2f}"), 400

    note = (data.get("note") or "").strip()[:200] or None
    p = Payment(customer_id=customer_id, amount=amount, note=note)
    db.session.add(p)
    db.session.commit()
    return jsonify({**p.to_dict(), "remaining_balance": money(balance - amount)}), 201


# ---------- sales ----------
@bp.post("/sales")
def create_sale():
    data = request.get_json(silent=True) or {}
    try:
        customer_id = int(data.get("customer_id"))
    except (TypeError, ValueError):
        return jsonify(error="customer_id is required"), 400

    customer = db.session.get(Customer, customer_id)
    if not customer:
        return jsonify(error="customer not found"), 404

    try:
        liters = _parse_decimal(data.get("liters"), "liters")
        ppl = _parse_decimal(data.get("price_per_liter"), "price_per_liter")
        total = (liters * ppl).quantize(TWO_PLACES)
        raw_paid = data.get("amount_paid")
        paid = total if raw_paid in (None, "") else _parse_decimal(raw_paid, "amount_paid")
        sold_at = _parse_datetime(data.get("sold_at"), "sold_at") or datetime.utcnow()
    except ValueError as e:
        return jsonify(error=str(e)), 400

    if liters <= 0:
        return jsonify(error="liters must be greater than 0"), 400
    if ppl < 0 or paid < 0:
        return jsonify(error="price and amount paid cannot be negative"), 400
    if paid > total:
        return jsonify(error=f"amount paid cannot exceed the total of KES {total:,.2f}"), 400
    if customer.is_walk_in and paid < total:
        return jsonify(error="walk-in sales must be paid in full — register the customer to sell on credit"), 400

    s = Sale(
        customer_id=customer_id,
        liters=liters,
        price_per_liter=ppl,
        amount_paid=paid,
        sold_at=sold_at,
    )
    db.session.add(s)
    db.session.commit()
    return jsonify(s.to_dict()), 201


@bp.delete("/sales/<int:sale_id>")
def delete_sale(sale_id):
    s = db.session.get(Sale, sale_id)
    if not s:
        return jsonify(error="sale not found"), 404
    payload = s.to_dict()
    db.session.delete(s)
    db.session.commit()
    return jsonify(payload), 200


@bp.get("/sales")
def list_sales():
    q = Sale.query

    customer_id = request.args.get("customer_id")
    if customer_id:
        try:
            q = q.filter(Sale.customer_id == int(customer_id))
        except ValueError:
            return jsonify(error="customer_id must be an integer"), 400

    try:
        start = _parse_datetime(request.args.get("start"), "start")
        end = _parse_datetime(request.args.get("end"), "end")
        limit = int(request.args.get("limit", 0))
    except ValueError as e:
        return jsonify(error=str(e)), 400
    if start:
        q = q.filter(Sale.sold_at >= start)
    if end:
        q = q.filter(Sale.sold_at <= end)

    q = q.order_by(Sale.sold_at.desc(), Sale.id.desc())
    if limit > 0:
        q = q.limit(limit)
    return jsonify([s.to_dict() for s in q.all()])


# ---------- stock ----------
@bp.put("/stock/<day_str>")
def set_stock(day_str):
    data = request.get_json(silent=True) or {}
    try:
        day = _parse_date(day_str, "date")
        liters = _parse_decimal(data.get("liters_available"), "liters_available")
    except ValueError as e:
        return jsonify(error=str(e)), 400
    if liters < 0:
        return jsonify(error="liters_available cannot be negative"), 400

    stock = DailyStock.query.filter_by(date=day).first()
    if stock is None:
        stock = DailyStock(date=day, liters_available=liters)
        db.session.add(stock)
    else:
        stock.liters_available = liters
    db.session.commit()
    return jsonify(stock.to_dict()), 200


# ---------- summary ----------
@bp.get("/summary/daily")
def daily_summary():
    try:
        tz_offset = _tz_offset()
        day_str = request.args.get("date")
        if day_str:
            day = _parse_date(day_str, "date")
        else:
            day = (datetime.utcnow() - timedelta(minutes=tz_offset)).date()
    except ValueError as e:
        return jsonify(error=str(e)), 400

    start, end = _local_day_bounds(day, tz_offset)

    total_liters, sales_value, paid_at_sale, num_sales = (
        db.session.query(
            func.coalesce(func.sum(Sale.liters), 0),
            func.coalesce(func.sum(func.round(Sale.liters * Sale.price_per_liter, 2)), 0),
            func.coalesce(func.sum(Sale.amount_paid), 0),
            func.count(Sale.id),
        )
        .filter(Sale.sold_at >= start, Sale.sold_at < end)
        .one()
    )
    debt_payments = (
        db.session.query(func.coalesce(func.sum(Payment.amount), 0))
        .filter(Payment.paid_at >= start, Payment.paid_at < end)
        .scalar()
    )

    cash_collected = Decimal(str(paid_at_sale)) + Decimal(str(debt_payments))
    outstanding = sum((Decimal(str(r["balance"])) for r in _customer_rows()), ZERO)

    stock = DailyStock.query.filter_by(date=day).first()
    previous = (
        DailyStock.query.filter(DailyStock.date < day)
        .order_by(DailyStock.date.desc())
        .first()
    )
    stock_liters = float(stock.liters_available) if stock else None
    total_liters = round(float(total_liters), 2)

    return jsonify({
        "date": day.isoformat(),
        "total_liters": total_liters,
        "number_of_sales": int(num_sales),
        "sales_value": money(sales_value),
        "paid_at_sale": money(paid_at_sale),
        "debt_payments": money(debt_payments),
        "cash_collected": money(cash_collected),
        "total_revenue": money(cash_collected),
        "outstanding_balance": money(outstanding),
        "stock_liters": stock_liters,
        "remaining_liters": round(stock_liters - total_liters, 2) if stock else None,
        "suggested_stock": float(previous.liters_available) if previous else None,
    })
