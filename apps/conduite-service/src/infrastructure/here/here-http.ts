import { GatewayTimeoutException, ServiceUnavailableException } from '@nestjs/common';
import type { ConduiteConfig } from '../../config/conduite-config';

export async function hereRequest(
  url: URL,
  config: ConduiteConfig,
  init?: RequestInit,
): Promise<Response> {
  if (!config.here.apiKey) {
    throw new ServiceUnavailableException(
      'Le fournisseur de recherche de lieux n’est pas configuré.',
    );
  }

  url.searchParams.set('apiKey', config.here.apiKey);
  try {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(config.here.timeoutMs),
    });
    if (!response.ok) {
      throw new ServiceUnavailableException(
        'Le fournisseur de recherche de lieux est indisponible.',
      );
    }
    return response;
  } catch (error) {
    if (error instanceof GatewayTimeoutException || error instanceof ServiceUnavailableException) {
      throw error;
    }
    if (
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError')
    ) {
      throw new GatewayTimeoutException(
        'Le fournisseur de recherche de lieux a dépassé le délai autorisé.',
      );
    }
    throw new ServiceUnavailableException(
      'Le fournisseur de recherche de lieux est indisponible.',
    );
  }
}
