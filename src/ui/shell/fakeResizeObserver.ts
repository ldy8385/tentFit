// 테스트 전용: 손으로 크기 변화를 알리는 ResizeObserver. vi.stubGlobal('ResizeObserver', FakeResizeObserver)로 씁니다.
// 앱 코드는 이 파일을 import하지 않습니다.
export class FakeResizeObserver {
  static all: FakeResizeObserver[] = []
  targets: Element[] = []
  constructor(private readonly cb: ResizeObserverCallback) {
    FakeResizeObserver.all.push(this)
  }
  observe(el: Element) {
    this.targets.push(el)
  }
  unobserve() {}
  disconnect() {
    this.targets = []
  }
  static resize(el: Element, height: number) {
    for (const ro of FakeResizeObserver.all) {
      if (!ro.targets.includes(el)) continue
      const entry = { target: el, contentRect: { height, width: 390 } } as unknown as ResizeObserverEntry
      ro.cb([entry], ro as unknown as ResizeObserver)
    }
  }
}
