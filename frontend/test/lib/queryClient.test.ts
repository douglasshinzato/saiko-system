import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api'
import { queryClient } from '@/lib/queryClient'

const retry = queryClient.getDefaultOptions().queries!.retry as (
  failures: number,
  error: Error,
) => boolean

describe('repetição de consultas com erro', () => {
  it.each([401, 403])('não repete em erro %i', (status) => {
    expect(retry(0, new ApiError(status, ''))).toBe(false)
  })

  it.each([new ApiError(500, ''), new TypeError('Failed to fetch')])(
    'repete até 2 vezes em %s',
    (error) => {
      expect([0, 1, 2].map((failures) => retry(failures, error))).toEqual([true, true, false])
    },
  )
})
