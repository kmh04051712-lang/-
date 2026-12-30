/**
 * Gemini 약관에서 무료 티어로 서비스할 수 없는 곳: 유럽경제지역, 스위스, 영국 (D47).
 * 나라는 Vercel이 붙이는 머리글로 안다. 내 컴퓨터에서는 머리글이 없어 막지 않는다.
 */
const CLOSED = new Set(
  'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO CH GB'.split(' '),
)

export const isClosedRegion = (request: Request) => CLOSED.has(request.headers.get('x-vercel-ip-country') ?? '')
