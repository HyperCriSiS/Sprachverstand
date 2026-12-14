export interface MessageDisplayScripting {
  getRegisteredScripts(): Promise<readonly {id: string; runAt?: string}[]>;
  registerScripts(scripts: {id: string; js: string[]; runAt: "document_end"}[]): Promise<void>;
  unregisterScripts(filter: {ids: string[]}): Promise<void>;
}

export async function registerMessageScript(api: MessageDisplayScripting): Promise<void> {
  const id = "sprachverstand-message-display";
  // Ohne Filter: Thunderbird meldet einen Konsolenfehler, wenn eine
  // abgefragte ID noch nicht registriert ist.
  const registered = await api.getRegisteredScripts();
  const existing = registered.find(script => script.id === id);
  if (existing?.runAt === "document_end") return;
  if (existing) await api.unregisterScripts({ids: [id]});
  await api.registerScripts([{id, js: ["content.js"], runAt: "document_end"}]);
}
