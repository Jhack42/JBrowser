import type { BrowserUpdateErrorCode, BrowserUpdateErrorStage } from '../../preload/types'

export function classifyUpdateError(
  error: unknown,
  stage: BrowserUpdateErrorStage
): BrowserUpdateErrorCode
export function updateErrorMessage(errorCode: BrowserUpdateErrorCode): string
export function getSafeTechnicalMessage(error: unknown, secret?: string): string
