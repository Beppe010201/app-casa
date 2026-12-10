import { createContext } from 'react'

/**
 * The signed-in user, for the parts of the Shopping section that keep a copy
 * on the device (templates). Null outside the section (and in tests): then
 * nothing is kept on the device.
 */
export const ShoppingUserContext = createContext<string | null>(null)

export const ShoppingUser = ShoppingUserContext.Provider
