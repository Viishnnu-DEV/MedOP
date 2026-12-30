import { Router } from 'express';
import { z } from 'zod';
import { languages, type Lang } from '@medichain/shared';
import { validate, HttpError } from '../../middleware/http';
import { limit } from '../auth/router';
const {
  BHASHINI_USER_ID: userID,
  BHASHINI_API_KEY: ulcaApiKey,
  BHASHINI_PIPELINE_ID: pipelineId,
  BHASHINI_INFERENCE_KEY: inferenceKey,
} = process.env;
const INFERENCE_URL =
  'https://dhruva-api.bhashini.gov.in/services/inference/pipeline';
const configured = !!inferenceKey || !!(userID && ulcaApiKey && pipelineId);
type Task = 'tts' | 'asr' | 'translation';
const directServiceId = (taskType: Task, lang: Lang) => {
  if (taskType === 'translation') return 'ai4bharat/indictrans-v2-all-gpu--t4';
  if (taskType === 'tts')
    return lang === 'en'
      ? 'ai4bharat/indic-tts-coqui-misc-gpu--t4'
      : lang === 'hi'
        ? 'ai4bharat/indic-tts-coqui-indo_aryan-gpu--t4'
        : 'ai4bharat/indic-tts-coqui-dravidian-gpu--t4';
  return lang === 'en'
    ? 'ai4bharat/whisper-medium-en--gpu--t4'
    : lang === 'hi'
      ? 'ai4bharat/conformer-hi-gpu--t4'
      : 'ai4bharat/conformer-multilingual-dravidian-gpu--t4';
};
export interface SpeechProvider {
  run(task: Task, lang: Lang, value: string): Promise<string>;
}
const provider: SpeechProvider = {
  async run(taskType, sourceLanguage, value) {
    if (!configured) throw Error();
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
    let callbackUrl = INFERENCE_URL;
    let authHeader: Record<string, string> = {};
    let serviceId = directServiceId(taskType, sourceLanguage);
    let gender = 'female';
    if (inferenceKey) {
      authHeader = { Authorization: inferenceKey };
    } else if (userID && ulcaApiKey && pipelineId) {
      const info = await post(
        'https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline',
        { userID, ulcaApiKey },
        {
          pipelineTasks: [{ taskType, config: { language } }],
          pipelineRequestConfig: { pipelineId },
        },
      );
      const endpoint = info.pipelineInferenceAPIEndPoint;
      callbackUrl = endpoint.callbackUrl;
      if (new URL(callbackUrl).origin !== 'https://dhruva-api.bhashini.gov.in')
        throw Error();
      const service = info.pipelineResponseConfig
        .find((task: { taskType: string }) => task.taskType === taskType)
        ?.config.find(
          (item: {
            language?: { sourceLanguage: string; targetLanguage?: string };
          }) =>
            item.language?.sourceLanguage === sourceLanguage &&
            (taskType !== 'translation' ||
              item.language.targetLanguage === 'en'),
        );
      if (!service) throw Error();
      serviceId = service.serviceId;
      gender = service.supportedVoices?.[0] ?? 'female';
      authHeader = {
        [endpoint.inferenceApiKey.name]: endpoint.inferenceApiKey.value,
      };
    } else {
      throw Error();
    }
    const config = {
      serviceId,
      language,
      ...(taskType === 'asr'
        ? { audioFormat: 'wav', samplingRate: 16000 }
        : taskType === 'tts'
          ? { gender }
          : {}),
    };
    const inputData =
      taskType === 'asr'
        ? { audio: [{ audioContent: value }] }
        : { input: [{ source: value }] };
    const data = await post(callbackUrl, authHeader, {
      pipelineTasks: [{ taskType, config }],
      inputData,
    });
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
