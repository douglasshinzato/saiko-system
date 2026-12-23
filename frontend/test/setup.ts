import { afterEach, beforeEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import { queryClient } from '@/lib/queryClient'

beforeEach(() => {
  localStorage.clear()
  queryClient.clear()
})

afterEach(() => cleanup())
