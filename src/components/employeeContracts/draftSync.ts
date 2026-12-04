// Формоос гарах үед илгээсэн ноорог хадгалалт дуусахыг жагсаалт хүлээнэ (хуучин утга харуулахгүй)
let pending: Promise<unknown> = Promise.resolve()

export function trackDraftSave(p: Promise<unknown>) {
  pending = p
}

export function waitForDraftSaves(): Promise<void> {
  return pending.then(
    () => undefined,
    () => undefined
  )
}
