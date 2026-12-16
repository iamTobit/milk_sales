from datetime import datetime, date
from decimal import Decimal
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()

WALK_IN_NAME = "Walk-in Customer (Cash)"

TWO_PLACES = Decimal("0.01")


def iso_utc(dt):
    """Serialize a naive UTC datetime so browsers parse it as UTC, not local time."""
    return dt.isoformat() + "Z" if dt else None


def money(value):
    return float(Decimal(value or 0).quantize(TWO_PLACES))


class Customer(db.Model):
    __tablename__ = "customers"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    phone = db.Column(db.String(30), nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    sales = db.relationship(
        "Sale",
        backref="customer",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    payments = db.relationship(
        "Payment",
        backref="customer",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    @property
    def is_walk_in(self):
        return self.name == WALK_IN_NAME

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "phone": self.phone,
            "created_at": iso_utc(self.created_at),
            "is_walk_in": self.is_walk_in,
        }


def get_walk_in_customer():
    """Return the built-in walk-in (cash) customer, creating it safely if needed."""
    c = Customer.query.filter_by(name=WALK_IN_NAME).order_by(Customer.id.asc()).first()
    if c is None:
        c = Customer(name=WALK_IN_NAME)
        db.session.add(c)
        db.session.commit()
    return c


class Sale(db.Model):
    __tablename__ = "sales"

    id = db.Column(db.Integer, primary_key=True)
    customer_id = db.Column(
        db.Integer,
        db.ForeignKey("customers.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    liters = db.Column(db.Numeric(10, 2), nullable=False)
    price_per_liter = db.Column(db.Numeric(10, 2), nullable=False)
    amount_paid = db.Column(db.Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    sold_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False, index=True)

    @property
    def total_amount(self):
        return (Decimal(self.liters) * Decimal(self.price_per_liter)).quantize(TWO_PLACES)

    @property
    def balance(self):
        return max(self.total_amount - Decimal(self.amount_paid), Decimal("0.00"))

    @property
    def status(self):
        if self.balance <= 0:
            return "paid"
        if Decimal(self.amount_paid) > 0:
            return "partial"
        return "unpaid"

    def to_dict(self):
        return {
            "id": self.id,
            "customer_id": self.customer_id,
            "customer_name": self.customer.name if self.customer else None,
            "is_walk_in": bool(self.customer and self.customer.is_walk_in),
            "liters": float(self.liters),
            "price_per_liter": float(self.price_per_liter),
            "amount_paid": money(self.amount_paid),
            "total_amount": money(self.total_amount),
            "balance": money(self.balance),
            "status": self.status,
            "sold_at": iso_utc(self.sold_at),
        }


class Payment(db.Model):
    """A debt payment made after the original sale."""

    __tablename__ = "payments"

    id = db.Column(db.Integer, primary_key=True)
    customer_id = db.Column(
        db.Integer,
        db.ForeignKey("customers.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    amount = db.Column(db.Numeric(10, 2), nullable=False)
    note = db.Column(db.String(200), nullable=True)
    paid_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False, index=True)

    def to_dict(self):
        return {
            "id": self.id,
            "customer_id": self.customer_id,
            "amount": money(self.amount),
            "note": self.note,
            "paid_at": iso_utc(self.paid_at),
        }


class DailyStock(db.Model):
    """Liters of milk available for sale on a given (local) day."""

    __tablename__ = "daily_stock"

    id = db.Column(db.Integer, primary_key=True)
    date = db.Column(db.Date, unique=True, nullable=False, index=True)
    liters_available = db.Column(db.Numeric(10, 2), nullable=False)
    updated_at = db.Column(
        db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False
    )

    def to_dict(self):
        return {
            "date": self.date.isoformat(),
            "liters_available": float(self.liters_available),
        }
