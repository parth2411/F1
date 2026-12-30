import express, { Request, Response } from 'express'
import * as f1 from '../services/F1Service'
import { getPrediction } from '../services/prediction'
import { UpstreamError } from '../services/upstream'

const router = express.Router()

/** Parses integer route params, runs the handler and maps errors to a JSON reply. */
const route = (names: string[], handler: (...n: number[]) => Promise<unknown>) => async (req: Request, res: Response) => {
  const args = names.map((n) => (/^\d{1,9}$/.test(req.params[n]) ? Number(req.params[n]) : NaN))
  const year = args[names.indexOf('year')]
  if (args.some(Number.isNaN) || (year !== undefined && (year < f1.FIRST_YEAR || year > new Date().getFullYear() + 1))) {
    return res.status(400).json({ success: false, error: `Invalid request. Seasons start at ${f1.FIRST_YEAR}.` })
  }
  try {
    res.json({ success: true, data: await handler(...args) })
  } catch (err) {
    if (!(err instanceof UpstreamError)) console.error(err)
    const status = err instanceof UpstreamError ? err.status : 500
    res.status(status).json({ success: false, error: err instanceof UpstreamError ? err.message : 'Something went wrong while loading F1 data.' })
  }
}

router.get('/current', route([], f1.getCurrent))
router.get('/season/:year', route(['year'], f1.getSeason))
router.get('/championship/:year', route(['year'], f1.getChampionship))
router.get('/prediction/:year/:key', route(['year', 'key'], getPrediction))
router.get('/outlines/:year', route(['year'], f1.getOutlines))
router.get('/circuit/:key/:year', route(['key', 'year'], f1.getCircuit))
router.get('/session/:key', route(['key'], f1.getSession))
router.get('/session/:key/intervals', route(['key'], f1.getIntervals))
router.get('/session/:key/frames/:chunk', route(['key', 'chunk'], f1.getFrames))
router.get('/session/:key/telemetry/:driver/:lap', route(['key', 'driver', 'lap'], f1.getTelemetry))

export default router
