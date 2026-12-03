import axios from 'axios';
import { IVacancySource } from '../../application/ports/vacancy-source.port';
import { AppConfig, SelecaoOrganizer } from '../../shared/config/app.config';
import { AOCP_SOURCE_ID, AocpSource } from './aocp.source';
import { CEBRASPE_SOURCE_ID, CebraspeSource } from './cebraspe.source';
import { CESGRANRIO_SOURCE_ID, CesgranrioSource } from './cesgranrio.source';
import { CONSULPLAN_SOURCE_ID, ConsulplanSource } from './consulplan.source';
import { IBADE_SOURCE_ID, IbadeSource } from './ibade.source';
import { RobotsPolicy } from './robots-policy';
import {
  IBFC_SOURCE_ID,
  SELECON_SOURCE_ID,
  SelecaoSource,
} from './selecao.source';

const REQUEST_TIMEOUT_MS = 15_000;
const ROBOTS_TTL_MS = 24 * 60 * 60 * 1000;

/** robots.txt of the host at baseUrl, read with the bot's own User-Agent. */
function createRobotsPolicy(baseUrl: string, userAgent: string): RobotsPolicy {
  return new RobotsPolicy({
    baseUrl,
    userAgent,
    ttlMs: ROBOTS_TTL_MS,
    fetchRobots: async (url) => {
      // HTTP error statuses are answers the policy interprets; only network failures throw.
      const response = await axios.get<unknown>(url, {
        timeout: REQUEST_TIMEOUT_MS,
        headers: { 'User-Agent': userAgent },
        responseType: 'text',
        validateStatus: () => true,
      });
      return {
        status: response.status,
        body: typeof response.data === 'string' ? response.data : '',
      };
    },
  });
}

function createCebraspeSource(config: AppConfig): IVacancySource {
  const { userAgent } = config.scraper;
  const { apiUrl, siteUrl, requestDelayMs } = config.scraper.cebraspe;

  return new CebraspeSource(
    {
      apiUrl,
      siteUrl,
      userAgent,
      timeoutMs: REQUEST_TIMEOUT_MS,
      delayMs: requestDelayMs,
    },
    axios,
    undefined,
    // robots.txt lives at the root of the API host, not under its path.
    createRobotsPolicy(new URL(apiUrl).origin, userAgent),
  );
}

function createCesgranrioSource(config: AppConfig): IVacancySource {
  const { userAgent } = config.scraper;
  const { apiUrl, maxAgeDays } = config.scraper.cesgranrio;

  return new CesgranrioSource(
    { apiUrl, userAgent, timeoutMs: REQUEST_TIMEOUT_MS, maxAgeDays },
    createRobotsPolicy(new URL(apiUrl).origin, userAgent),
  );
}

function createAocpSource(config: AppConfig): IVacancySource {
  const { userAgent } = config.scraper;
  const { siteUrl, requestDelayMs } = config.scraper.aocp;

  return new AocpSource(
    {
      siteUrl,
      userAgent,
      timeoutMs: REQUEST_TIMEOUT_MS,
      delayMs: requestDelayMs,
    },
    createRobotsPolicy(new URL(siteUrl).origin, userAgent),
  );
}

function createConsulplanSource(config: AppConfig): IVacancySource {
  const { userAgent } = config.scraper;
  const { siteUrl } = config.scraper.consulplan;

  return new ConsulplanSource(
    { siteUrl, userAgent, timeoutMs: REQUEST_TIMEOUT_MS },
    createRobotsPolicy(new URL(siteUrl).origin, userAgent),
  );
}

function createIbadeSource(config: AppConfig): IVacancySource {
  const { userAgent } = config.scraper;
  const { portalUrl } = config.scraper.ibade;

  return new IbadeSource(
    { portalUrl, userAgent, timeoutMs: REQUEST_TIMEOUT_MS },
    createRobotsPolicy(new URL(portalUrl).origin, userAgent),
  );
}

function createSelecaoSource(
  config: AppConfig,
  organizer: SelecaoOrganizer,
): IVacancySource {
  const { userAgent } = config.scraper;
  const { baseUrls, requestDelayMs } = config.scraper.selecao;

  return new SelecaoSource(
    {
      id: organizer,
      baseUrls: baseUrls[organizer],
      userAgent,
      timeoutMs: REQUEST_TIMEOUT_MS,
      delayMs: requestDelayMs,
    },
    // Each host has its own robots.txt.
    (origin) => createRobotsPolicy(origin, userAgent),
  );
}

/** Builds the vacancy sources the configuration enables, and only those. */
export function createVacancySources(config: AppConfig): IVacancySource[] {
  return config.scraper.enabledSources.map((id) => {
    switch (id) {
      case CEBRASPE_SOURCE_ID:
        return createCebraspeSource(config);
      case CESGRANRIO_SOURCE_ID:
        return createCesgranrioSource(config);
      case AOCP_SOURCE_ID:
        return createAocpSource(config);
      case CONSULPLAN_SOURCE_ID:
        return createConsulplanSource(config);
      case IBADE_SOURCE_ID:
        return createIbadeSource(config);
      case SELECON_SOURCE_ID:
      case IBFC_SOURCE_ID:
        return createSelecaoSource(config, id);
      default:
        throw new Error(`Unknown vacancy source: ${id}`);
    }
  });
}
