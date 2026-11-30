import { describe, expect, it } from 'vitest'
import { presetRequestRejection } from './devPresetPlugin'

/** 개발 서버 화면(localhost:5173)의 fetch가 보내는 헤더 */
const SAME = { host: 'localhost:5173', origin: 'http://localhost:5173', 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' }

describe('개발 서버 프리셋 엔드포인트: 같은 화면의 JSON 요청만(전체 점검 2026-11-30)', () => {
  it('같은 화면의 fetch(JSON)와 헤더 없는 도구 요청(curl 등)은 받는다', () => {
    expect(presetRequestRejection(SAME)).toBeNull()
    expect(presetRequestRejection({ ...SAME, 'content-type': 'application/json; charset=utf-8' })).toBeNull()
    expect(presetRequestRejection({ host: 'localhost:5173', 'content-type': 'application/json' })).toBeNull()
    // 휴대폰에서 LAN 주소로 연 개발 서버
    expect(presetRequestRejection({ ...SAME, host: '192.168.0.7:5173', origin: 'http://192.168.0.7:5173' })).toBeNull()
  })

  it('다른 사이트에서 온 요청은 거부한다(출처·요청 출처 표시)', () => {
    expect(presetRequestRejection({ ...SAME, origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' })).not.toBeNull()
    expect(presetRequestRejection({ ...SAME, origin: 'https://evil.example' })).not.toBeNull()
    expect(presetRequestRejection({ ...SAME, 'sec-fetch-site': 'same-site' })).not.toBeNull()
    expect(presetRequestRejection({ ...SAME, origin: 'null' })).not.toBeNull()
  })

  it('JSON이 아닌 본문(사전 요청 없이 보낼 수 있는 text/plain 등)은 거부한다', () => {
    expect(presetRequestRejection({ ...SAME, 'content-type': 'text/plain' })).not.toBeNull()
    expect(presetRequestRejection({ host: 'localhost:5173' })).not.toBeNull()
  })
})
