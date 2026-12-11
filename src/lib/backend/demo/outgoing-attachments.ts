// Prepares and copies the attachments of demo messages.

import type { AttachmentMeta, OutgoingAttachment } from '../types.ts';
import { bytesToBase64, revokeAttachmentUrl } from './attachments.ts';
import { generateId, type DemoState } from './store.ts';

function isOutgoingAttachment(
  att: OutgoingAttachment | AttachmentMeta
): att is OutgoingAttachment {
  return 'data' in att;
}

type PreparedAttachment =
  | {
      kind: 'new';
      id: string;
      filename: string;
      contentType: string;
      size: number;
      base64: string;
    }
  | {
      kind: 'existing';
      meta: AttachmentMeta;
    };

export async function prepareAttachments(
  items: (OutgoingAttachment | AttachmentMeta)[]
): Promise<PreparedAttachment[]> {
  const prepared: PreparedAttachment[] = [];
  for (const item of items) {
    if (isOutgoingAttachment(item)) {
      const buffer = await item.data.arrayBuffer();
      prepared.push({
        kind: 'new',
        id: generateId(),
        filename: item.filename,
        contentType: item.contentType || 'application/octet-stream',
        size: item.size,
        base64: bytesToBase64(new Uint8Array(buffer)),
      });
    } else {
      prepared.push({ kind: 'existing', meta: item });
    }
  }
  return prepared;
}

export function applyPreparedAttachments(
  state: DemoState,
  messageId: string,
  prepared: PreparedAttachment[]
): AttachmentMeta[] {
  return prepared.map((item) => {
    if (item.kind === 'new') {
      state.customAttachments[item.id] = {
        contentType: item.contentType,
        base64: item.base64,
      };
      return {
        id: item.id,
        messageId,
        filename: item.filename,
        contentType: item.contentType,
        size: item.size,
      };
    }
    return {
      ...item.meta,
      messageId,
    };
  });
}

export function pruneUnusedCustomAttachments(
  state: DemoState,
  candidateIds: Iterable<string>
): void {
  const stillReferenced = new Set<string>();
  for (const msg of state.messages) {
    for (const att of msg.attachments) {
      stillReferenced.add(att.id);
    }
  }
  for (const id of candidateIds) {
    if (!stillReferenced.has(id)) {
      delete state.customAttachments[id];
      revokeAttachmentUrl(id);
    }
  }
}

export function cloneAttachmentsForCopy(
  attachments: AttachmentMeta[],
  newMessageId: string
): AttachmentMeta[] {
  return attachments.map((att) => ({
    ...att,
    messageId: newMessageId,
  }));
}
