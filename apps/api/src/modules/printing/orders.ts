import type { ClientSession } from 'mongoose';
import { models } from '../../models.js';
import { delta } from '../points/service.js';

// Serialize order creation and completion with moderation, without changing the listing date.
export async function lockPrintablePdf(id: string, session: ClientSession) {
  const result = await models.docs.updateOne({
    _id: id, type: 'digital', status: 'approved', fileFormat: { $nin: ['doc', 'docx'] },
    sourceFileFormat: { $exists: false },
  }, { $inc: { dealVersion: 1 } }, { session, timestamps: false });
  return result.matchedCount === 1;
}

export async function cancelPendingPrints(doc: string, session: ClientSession) {
  const pending = await models.printOrders.find({ doc, status: 'requested' }).session(session);
  for (const order of pending) {
    order.status = 'cancelled';
    order.pickupCode = undefined;
    order.total = 0;
    await order.save({ session });
    if (!order.points) continue;
    // Refund only a recorded debit, never an amount supplied by the client.
    const debit = await models.points.findOne({ user: order.user, key: 'print:' + order.id, amount: { $lt: 0 } }).session(session);
    if (debit) await delta(order.user!, 'refund:print:' + order.id, -debit.amount!, 'Hoàn điểm đơn in do tài liệu bị gỡ', session);
  }
}
