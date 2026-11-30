import type { ThreadMessageProjection, ThreadVisual } from "@zli-v2/contracts";
import { useState } from "react";

import { IconButton } from "../ui/Button.js";
import { Dialog } from "../ui/Dialog.js";
import { ChatImage } from "./ChatImage.js";
import { VisualFrame } from "./VisualFrame.js";

/** A page or image the agent showed with show_html or show_image, in the reply column. */
export function ShownVisual({ message, visual }: { message: ThreadMessageProjection; visual: ThreadVisual }) {
  if (visual.kind === "html") return <ShownPage visual={visual} />;
  const image = message.attachments?.[0];
  if (!image) return null;
  return (
    <figure className="chat-shown chat-shown-image">
      <ChatImage
        source={{ attachment: image.path, threadId: message.threadId, name: image.name }}
        alt={visual.caption}
      />
      {visual.caption ? <figcaption>{visual.caption}</figcaption> : null}
    </figure>
  );
}

function ShownPage({ visual }: { visual: Extract<ThreadVisual, { kind: "html" }> }) {
  const [full, setFull] = useState(false);
  return (
    <figure className="chat-shown chat-shown-page" aria-label={visual.title}>
      <figcaption className="chat-shown-bar">
        <span className="chat-shown-title">{visual.title}</span>
        <IconButton label="Open full size" icon="maximize" size="xs" iconSize={12} onClick={() => setFull(true)} />
      </figcaption>
      <VisualFrame
        className="chat-shown-frame"
        html={visual.html}
        title={visual.title}
        mode="shown"
        height={visual.height}
      />
      {full ? (
        <Dialog
          label={visual.title}
          title={visual.title}
          size="lg"
          className="chat-shown-dialog"
          stacked
          onClose={() => setFull(false)}
        >
          <VisualFrame className="chat-shown-dialog-frame" html={visual.html} title={visual.title} mode="shown" fill />
        </Dialog>
      ) : null}
    </figure>
  );
}
