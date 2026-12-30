import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { PriceLine } from '../../commerce/price-lines';
import { isValidObjectId, Model, Types } from 'mongoose';
import { Addon, Order, Payment, Refund, Voucher } from '../../schemas';
import { BOOKED, MADE } from '../customers/customer.pipeline';

export interface StoredOrderItem {
  id: string;
  productId: string;
  title: { en: string };
  variantName: { en: string };
  date: string;
  slot: string;
  pax: { adult: number; child: number; infant: number };
  addons?: { id: string; qty: number }[];
  lineTotalMinor: number;
  priceLines?: PriceLine[];
  cancellation: { kind: string; hours?: number; percent?: number };
  start: string;
}

export interface StoredOrder {
  _id: Types.ObjectId;
  reference: string;
  createdAt: Date;
  updatedAt: Date;
  status: string;
  source: string;
  paymentMode?: string;
  currency: string;
  promoCode?: string;
  pickup?: string;
  requests?: string;
  email: string;
  contact: { name: string; email: string; phone: string };
  travellers?: { firstName: string; lastName: string; lead: boolean }[];
  items: StoredOrderItem[];
  totals: { subtotalMinor: number; discountMinor: number; taxMinor: number; totalMinor: number };
  refundedMinor?: number;
  notes?: { at: string; text: string; author: string }[];
  customerKey?: string;
  cancelReason?: string;
}

export interface StoredPayment {
  _id: Types.ObjectId;
  provider: string;
  status: string;
  amountMinor: number;
  createdAt: Date;
}

@Injectable()
export class OrderDetailRepository {
  constructor(
    @InjectModel(Order.name) private readonly orders: Model<Order>,
    @InjectModel(Payment.name) private readonly payments: Model<Payment>,
    @InjectModel(Voucher.name) private readonly vouchers: Model<Voucher>,
    @InjectModel(Addon.name) private readonly addons: Model<Addon>,
    @InjectModel(Refund.name) private readonly refunds: Model<Refund>,
  ) {}

  async order(orderId: string): Promise<StoredOrder | null> {
    if (!isValidObjectId(orderId)) return null;
    return this.orders.findById(orderId).select('-cartId -paymentIds').lean<StoredOrder>();
  }

  /** What the order's screen shows from other collections, one query each. */
  async related(order: StoredOrder) {
    const orderId = String(order._id);
    const extraIds = order.items.flatMap((item) => (item.addons ?? []).map((addon) => addon.id));
    const [payments, vouchers, addons, pending] = await Promise.all([
      this.payments
        .find({ orderId })
        .sort({ createdAt: 1, _id: 1 })
        .select('provider status amountMinor createdAt')
        .lean<StoredPayment[]>(),
      this.vouchers.find({ orderId }).sort({ _id: 1 }).select('code orderItemId').lean(),
      this.addons
        .find({ _id: { $in: extraIds.filter((id) => isValidObjectId(id)) } })
        .select('name')
        .lean(),
      this.refunds.find({ orderId, status: 'pending' }).select('amountMinor').lean(),
    ]);
    const pendingRefundMinor = pending.reduce((sum, entry) => sum + entry.amountMinor, 0);
    return { payments, vouchers, addons, pendingRefundMinor };
  }

  /** The bookings made with one email, and the payments made for them. */
  async customer(customerKey: string) {
    const found = await this.orders
      .find({ customerKey, status: { $in: BOOKED } })
      .sort({ createdAt: -1 })
      .select('status createdAt refundedMinor')
      .lean<{ _id: Types.ObjectId; status: string; createdAt: Date; refundedMinor?: number }[]>();
    const payments = await this.payments
      .find({ orderId: { $in: found.map((order) => String(order._id)) } })
      .select('orderId status amountMinor refundStartedAt')
      .lean<{ orderId: string; status: string; amountMinor: number; refundStartedAt?: Date }[]>();
    // As on the customer screen: cancelled before anything was booked is not a booking.
    const made = new Set(
      payments
        .filter((payment) => MADE.includes(payment.status) && !payment.refundStartedAt)
        .map((payment) => payment.orderId),
    );
    const orders = found.filter(
      (order) => order.status !== 'cancelled' || made.has(String(order._id)),
    );
    const counted = new Set(orders.map((order) => String(order._id)));
    return { orders, payments: payments.filter((payment) => counted.has(payment.orderId)) };
  }
}
