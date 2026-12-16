import mongoose, { Schema } from 'mongoose';

export const models = {
  googleTransfers: mongoose.model("GoogleTransfer", new Schema({
    _id: String, codeHash: String, attempts: Number, ticketHash: String,
    sub: String, email: String, name: String, hd: String, expires: { type: Date, expires: 0 },
  })),
  disputes: mongoose.model("DealDispute",new Schema({_id:String,open:Boolean,version:Number},{timestamps:true})),
  moderationConfigs: mongoose.model('ModerationConfig', new Schema({
    _id:String, version:{type:Number,default:0}, settings:Schema.Types.Mixed, runs:Number,
  },{timestamps:true})),
  screeningRuns: mongoose.model('ScreeningRun', new Schema({
    finished: { type: Date, index: true }, elapsed: Number, version: Number,
    auto: Boolean, failed: Boolean, priority: Number, flags: [String],
  })),
  moderationJobs: mongoose.model('ModerationJob', new Schema({
    _id:String, state:String, lease:Date, token:String, revision:Date, result:Schema.Types.Mixed,
    reviewOnly:Boolean, priority:Number, auto:Boolean, configVersion:Number, sampled:Boolean,
  },{timestamps:true}).index({state:1,lease:1})),
  vectors: mongoose.model('DocumentVector', new Schema({
    _id:String, hash:String, terms:Schema.Types.Mixed, revision:Date,
  }).index({hash:1})),
  users: mongoose.model('User', new Schema({
    googleId: { type: String, unique: true, sparse: true },
    name: String, email: { type: String, unique: true }, password: String, schoolId: String, majorId: String, specializationId: String, customSchool: String, customMajor: String, region: String,
    avatar: String, points: { type: Number, default: 0 }, role: { type: String, default: 'student' },
    saved: [String], savedPosts: [String], status: { type: String, default: 'active' }, dealVersion: Number,
  }, { timestamps: true })),
  resets: mongoose.model('PasswordReset', new Schema({
    _id: String, user: String, nonce: String, digest: String, attempts: Number, nextSend: Date,
    expires: { type: Date, expires: 0 },
  })),
  resetLimits: mongoose.model('ResetLimit', new Schema({
    _id: String, count: Number, expires: { type: Date, expires: 0 },
  })),
  tokens: mongoose.model('Session', new Schema({
    hash: { type: String, unique: true }, user: String, expires: { type: Date, expires: 0 },
  })),
  docs: mongoose.model('Document', new Schema({
    title: String, subject: String, category: String, description: String, type: String,
    price: Number, cover: String, coverSource: String, coverIllustration: Boolean, condition: String,
    sourceFileFormat: { type: String, enum: ['doc', 'docx'] as const },
    fileUrl: String, fileName: String, fileFormat: { type: String, enum: ['pdf', 'doc', 'docx'] as const }, storedPdfUrl: { type: String, select: false },
    obsoleteWordUrl: { type: String, select: false },
    pdf: { type: Buffer, select: false }, owner: String, status: String, feedback: String,
    downloadCount: Number, pdfPageCount: Number, hasPdfThumbnail: Boolean, pdfThumbnail: { type: Buffer, select: false },
    approvedAt: Date, submittedAt: Date, revisions: Number, dealVersion: Number,
  }, { timestamps: true })),
  convertedDocuments: mongoose.model('ConvertedDocument', new Schema({
    _id: String, pdf: { type: Buffer, required: true },
  })),
  deals: mongoose.model('Deal', new Schema({
    doc: String, buyer: String, seller: String, type: String, price: Number, location: String,
    time: String, proposedTime: String, proposedBy: String, status: String, cancellationReason: String, confirmations: [String], qrRequired: Boolean, qrVerifiedAt: Date,
    qrHash: { type: String, select: false }, qrExpires: { type: Date, select: false },
  }, { timestamps: true })),
  pdfReviewLocks: mongoose.model('PdfReviewLock', new Schema({ _id: String, version: Number })),
  pdfFingerprints: mongoose.model('PdfFingerprint', new Schema({ _id: String, doc: String })),
  points: mongoose.model('PointEntry', new Schema({
    key: { type: String, unique: true }, user: String, amount: Number, reason: String,
    rewardKind: String, pair: String, balanceAfter: Number,
  }, { timestamps: true }).index({ user: 1, rewardKind: 1, createdAt: 1 }).index({ pair: 1, createdAt: 1 })),
  messages: mongoose.model('Message', new Schema({
    from: String, to: String, text: String, doc: String,
    attachment: new Schema({ kind: String, name: String, size: Number, mime: String }, { _id: false }),
    attachmentBytes: { type: Buffer, select: false },
  }, { timestamps: true }).index({ from: 1, createdAt: -1, _id: -1 }).index({ to: 1, createdAt: -1, _id: -1 })),
  study: mongoose.model('StudyMaterial', new Schema({
    doc: { type: String, unique: true }, pages: [{ _id: false, page: Number, text: String }],
    pageCount: Number, paginationVersion: Number, summary: [String],
  }, { timestamps: true })),
  swapPreferences: mongoose.model('SwapPreference', new Schema({
    user: { type: String, unique: true }, have: String, want: String, wants: [String],
  }, { timestamps: true })),
  swapOffers: mongoose.model('SwapOffer', new Schema({
    region: String, members: [String], accepted: [String], verified: [String], status: String, qrMode: Boolean,
    handoffCodes: { type: [{ _id: false, owner: String, hash: String, expires: Date }], select: false },
    activeKey: { type: String, unique: true, sparse: true, select: false },
    books: [{ _id: false, doc: String, owner: String, receiver: String, title: String, value: Number }],
  }, { timestamps: true }).index({ members: 1, status: 1, createdAt: -1 })),
  communityPosts: mongoose.model('CommunityPost', new Schema({
    author: String, region: String, scope: String, topic: String, body: String, anonymous: Boolean, best: String,
  }, { timestamps: true }).index({ scope: 1, region: 1, createdAt: -1 })),
  communityComments: mongoose.model('CommunityComment', new Schema({
    post: String, author: String, parent: String, body: String, doc: String,
  }, { timestamps: true }).index({ post: 1, createdAt: 1 }).index({ post: 1, _id: 1 })),
  communityReactions: mongoose.model('CommunityReaction', new Schema({
    post: String, user: String, kind: String,
  }).index({ post: 1, user: 1 }, { unique: true })),
  reports: mongoose.model('Report', new Schema({
    user: String, doc: String, reason: String, description: String, image: String, status: String,
    resolvedAt: Date, resolution: String, note: String,
  }, { timestamps: true })),
  moderationLog: mongoose.model('ModerationLog', new Schema({
    actor: String, target: String, kind: String, action: String, note: String,
  }, { timestamps: true }).index({ kind: 1, action: 1, createdAt: 1 })),
  previews: mongoose.model('AdminPreview', new Schema({
    hash: { type: String, unique: true }, doc: String, user: String, session: String,
    expires: { type: Date, expires: 0 },
  })),
  interests: mongoose.model('Interest', new Schema({
    user: String, doc: String, kind: { type: String, enum: ['view', 'read', 'search', 'hide', 'save'] as const, required: true },
  }, { timestamps: true }).index({ user: 1, doc: 1, kind: 1 }, { unique: true })
    .index({ updatedAt: 1 }, { expireAfterSeconds: 90 * 86400 })),
  suggestions: mongoose.model('Suggestion', new Schema({
    user: String, rows: [{ _id: false, doc: String, x: [Number] }], clicked: [String],
  }, { timestamps: true }).index({ createdAt: 1 }, { expireAfterSeconds: 90 * 86400 })),
  opens: mongoose.model('DocumentOpen', new Schema({
    doc: String, user: String, download: Boolean,
  }, { timestamps: true }).index({ createdAt: 1 }).index({ user: 1, createdAt: -1 })),
  reviews: mongoose.model('Review', new Schema({
    deal: String, from: String, to: String, rating: Number, text: String,
  }, { timestamps: true }).index({ deal: 1, from: 1 }, { unique: true }).index({ to: 1 })),
};
models.deals.schema.index({ status: 1, doc: 1 });
const claimedDeal = { $in: ['requested', 'scheduled', 'waiting', 'completed'] };
models.deals.schema.index({ doc: 1 }, { unique: true, partialFilterExpression: { status: claimedDeal } });
models.deals.schema.index({ doc: 1, status: 1 });
