const express = require('express');
const { protect, requireAdmin } = require('../middleware/auth');
const Card = require('../models/Card');
const store = require('../models/inMemoryStore');
const { getDbStatus } = require('../config/db');
const reporting = require('../services/adminReporting');
const { activity, reverseClaim } = require('../services/adminActivity');
const { listOffers, saveOffer } = require('../services/rewardCatalog');
const { randomUUID } = require('node:crypto');

const router = express.Router();
router.use(protect, requireAdmin);

for (const kind of ['transactions', 'claims']) {
  router.get('/' + kind, async (req, res, next) => {
    try {
      const options = {
        search: typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '',
        userId: typeof req.query.userId === 'string' ? req.query.userId : '',
        page: Math.min(100000, Math.max(1, Number.parseInt(req.query.page, 10) || 1)), limit: 20,
      };
      res.json({ success: true, ...await activity(kind, options) });
    } catch (error) { next(error); }
  });
}

router.post('/claims/:userId/:id/reverse', async (req, res, next) => {
  try {
    const data = await reverseClaim(req.params.userId, req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Claim not found.' });
    res.json({ success: true, data });
  } catch (error) { next(error); }
});

router.get('/offers', async (req, res, next) => {
  try { res.json({ success: true, data: await listOffers(true) }); } catch (error) { next(error); }
});

async function updateOffer(req, res, next) {
  try {
    const { title, description, category, valueUSD, points } = req.body;
    if (typeof title !== 'string' || !title.trim() || title.length > 120 ||
      typeof description !== 'string' || !description.trim() || description.length > 500 ||
      !['travel', 'subscriptions', 'gift-cards', 'dining', 'cashback'].includes(category) ||
      !Number.isFinite(valueUSD) || valueUSD < 0.01 || valueUSD > 1000000 ||
      !Number.isSafeInteger(points) || points < 1 || points > 1000000000) {
      return res.status(400).json({ success: false, message: 'Enter valid offer details, value, and whole-number points.' });
    }
    const create = !req.params.id;
    const id = req.params.id || 'offer-' + randomUUID();
    const data = await saveOffer(id, { title: title.trim(), description: description.trim(), category, valueUSD, points }, create);
    if (!data) return res.status(404).json({ success: false, message: 'Offer not found.' });
    res.status(create ? 201 : 200).json({ success: true, data });
  } catch (error) { next(error); }
}
router.post('/offers', updateOffer);
router.put('/offers/:id', updateOffer);
router.patch('/offers/:id/availability', async (req, res, next) => {
  try {
    if (typeof req.body.archived !== 'boolean') return res.status(400).json({ success: false, message: 'Choose an availability status.' });
    const data = await saveOffer(req.params.id, { archived: req.body.archived }, false);
    if (!data) return res.status(404).json({ success: false, message: 'Offer not found.' });
    res.json({ success: true, data });
  } catch (error) { next(error); }
});

router.get('/overview', async (req, res, next) => {
  try {
    res.json({ success: true, data: await reporting.overview() });
  } catch (error) {
    next(error);
  }
});

router.get('/users', async (req, res, next) => {
  try {
    const page = Math.min(100000, Math.max(1, Number.parseInt(req.query.page, 10) || 1));
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    res.json({ success: true, ...await reporting.directory({ search, page, limit: 20 }) });
  } catch (error) {
    next(error);
  }
});

router.get('/users/:id', async (req, res, next) => {
  try {
    const data = await reporting.userDetails(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'User account not found.' });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.get('/cards', async (req, res, next) => {
  try {
    const data = getDbStatus().isConnected ? await Card.find().sort({ name: 1 }) :
      store.getAllCards().toSorted((a, b) => a.name.localeCompare(b.name));
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

async function saveCard(req, res, next) {
  try {
    const connected = getDbStatus().isConnected;
    const id = req.params.id;
    const current = id && (connected ? await Card.findById(id) : store.findCardById(id));
    if (id && !current) return res.status(404).json({ success: false, message: 'Catalog card not found.' });

    const { name, issuer, network, tier, annualFee, benefits } = req.body;
    if (typeof name !== 'string' || !name.trim() || typeof issuer !== 'string' || !issuer.trim() ||
      !Array.isArray(benefits) || benefits.some(benefit => !benefit || typeof benefit !== 'object')) {
      return res.status(400).json({ success: false, message: 'Enter a name, issuer, and a valid list of benefits.' });
    }
    const card = new Card({
      name: name.trim(), issuer: issuer.trim(), network, tier, annualFee,
      imageUrl: current?.imageUrl,
      benefits: benefits.map(benefit => ({
        benefitId: benefit.benefitId, title: benefit.title, category: benefit.category,
        unitType: benefit.category === 'lounge_visit' ? 'passes' :
          benefit.category === 'protection_coverage' ? 'coverage' : 'currency',
        dollarValueCap: benefit.dollarValueCap, totalUnits: benefit.totalUnits,
        unitValueEquivalent: benefit.unitValueEquivalent, resetPeriod: benefit.resetPeriod,
        description: benefit.description, instructions: benefit.instructions,
        matchingCriteria: benefit.matchingCriteria,
      })),
    });
    const validation = card.validateSync();
    if (validation) {
      return res.status(400).json({ success: false, message: Object.values(validation.errors)[0].message });
    }
    if (card.benefits.some(benefit => benefit.category === 'lounge_visit' &&
      (!Number.isInteger(benefit.totalUnits) || benefit.totalUnits < 1 || benefit.unitValueEquivalent <= 0))) {
      return res.status(400).json({ success: false, message: 'Lounge benefits need at least one whole visit and a positive value per visit.' });
    }

    const { _id, archived, createdAt, ...fields } = card.toObject();
    let data;
    if (connected) {
      data = current
        ? await Card.findByIdAndUpdate(id, { $set: fields }, { new: true, runValidators: true })
        : await card.save();
    } else {
      if (store.getAllCards().some(row => row.name === fields.name && row._id !== id)) {
        return res.status(409).json({ success: false, message: 'A card with that name already exists.' });
      }
      data = current ? Object.assign(current, fields) : store.createCard(fields);
    }
    res.status(current ? 200 : 201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

router.post('/cards', saveCard);
router.put('/cards/:id', saveCard);
router.patch('/cards/:id/archive', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { archived } = req.body;
    if (typeof archived !== 'boolean') return res.status(400).json({ success: false, message: 'Choose an archive status.' });
    const data = getDbStatus().isConnected ? await Card.findByIdAndUpdate(id, { $set: { archived } }, { new: true }) :
      store.findCardById(id);
    if (!data) return res.status(404).json({ success: false, message: 'Catalog card not found.' });
    if (!getDbStatus().isConnected) data.archived = archived;
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
