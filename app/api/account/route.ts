import { changeAccount } from '@/lib/server/account'
import { accountParts } from '@/lib/server/parts'

export const POST = (request: Request) => changeAccount(accountParts(), request)
