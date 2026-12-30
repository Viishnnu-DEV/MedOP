import { Router } from 'express';
import { z } from 'zod';
import { languages, type Lang } from '@medichain/shared';
import { validate, HttpError } from '../../middleware/http';
import { limit } from '../auth/router';
const {
  BHASHINI_USER_ID: userID,
  BHASHINI_API_KEY: ulcaApiKey,
  BHASHINI_PIPELINE_ID: pipelineId,
} = process.env;
const configured = !!(userID && ulcaApiKey && pipelineId);
type Task = 'tts' | 'asr' | 'translation';
export interface SpeechProvider {
  run(task: Task, lang: Lang, value: string): Promise<string>;
}
const provider: SpeechProvider = {
  async run(taskType, sourceLanguage, value) {
    if (!userID || !ulcaApiKey || !pipelineId) throw Error();
    const signal = AbortSignal.timeout(4500);
    async function post(
      url: string,
      headers: Record<string, string>,
      body: unknown,
    ) {
      const r = await fetch(url, {
        signal,
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw Error();
      return r.json();
    }
    const language = {
      sourceLanguage,
      ...(taskType === 'translation' ? { targetLanguage: 'en' } : {}),
    };
    const info = await post(
      'https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline',
      { userID, ulcaApiKey },
      {
        pipelineTasks: [{ taskType, config: { language } }],
        pipelineRequestConfig: { pipelineId },
      },
    );
    const { callbackUrl, inferenceApiKey } = info.pipelineInferenceAPIEndPoint;
    if (new URL(callbackUrl).origin !== 'https://dhruva-api.bhashini.gov.in')
      throw Error();
    const service = info.pipelineResponseConfig[0].config[0];
    const config = {
      serviceId: service.serviceId,
      language,
      ...(taskType === 'asr'
        ? { audioFormat: 'wav', samplingRate: 16000 }
        : taskType === 'tts'
          ? { gender: service.supportedVoices?.[0] ?? 'female' }
          : {}),
    };
    const inputData =
      taskType === 'asr'
        ? { audio: [{ audioContent: value }] }
        : { input: [{ source: value }] };
    const data = await post(
      callbackUrl,
      { [inferenceApiKey.name]: inferenceApiKey.value },
      { pipelineTasks: [{ taskType, config }], inputData },
    );
    const r = data.pipelineResponse[0];
    return z
      .string()
      .min(1)
      .parse(
        taskType === 'tts'
          ? r.audio[0].audioContent
          : taskType === 'asr'
            ? r.output[0].source
            : r.output[0].target,
      );
  },
};
export const translate = (value: string, lang: Lang) =>
  provider.run('translation', lang, value).catch(() => undefined);
export const speech = Router();
speech.use(limit(180));
speech.get('/', validate(), (_req, res) => res.json({ configured }));
for (const [path, task] of [
  ['hear', 'asr'],
  ['say', 'tts'],
] as const) {
  const input = z
    .object({
      lang: z.enum(languages),
      value:
        task === 'tts'
          ? z.string().min(1).max(4000)
          : z
              .string()
              .max(480000)
              .regex(/^UklGR[A-Za-z0-9+/=]+$/),
    })
    .strict();
  speech.post('/' + path, validate(input), async (_req, res) => {
    const { lang, value } = input.parse(res.locals.input.body);
    try {
      res.json({ value: await provider.run(task, lang, value) });
    } catch {
      throw new HttpError(503, 'SPEECH', 'Use touch or browser speech.');
    }
  });
}
