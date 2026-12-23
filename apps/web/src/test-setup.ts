import * as matchers from '@testing-library/jest-dom/matchers'

// Registered on the global `expect` the tests use. Importing `expect` from 'vitest' here (as
// '@testing-library/jest-dom/vitest' does) can give this file a different copy of vitest than the
// test files get, and then the matchers are missing from the tests' own `expect`.
expect.extend(matchers)

import { configure } from '@testing-library/react'

// The first screen of a file renders slowly while everything is still being loaded: give async queries more time.
configure({ asyncUtilTimeout: 4000 })
