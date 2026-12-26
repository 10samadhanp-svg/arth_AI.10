"use client";

import { useState } from "react";
import { Button, Card, Modal, Tabs, TextField } from "@/components/ui";

export function StyleguideInteractiveDemos() {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-ink">Tabs</h2>
        <Tabs
          ariaLabel="Example lesson views"
          items={[
            {
              id: "overview",
              label: "Overview",
              content: (
                <p className="text-sm text-ink-muted">
                  Keyboard accessible tabs supporting ArrowLeft, ArrowRight,
                  Home, and End keys.
                </p>
              ),
            },
            {
              id: "text",
              label: "Extracted text",
              content: (
                <p className="font-mono text-xs text-ink">
                  The Arithmetic Logic Unit performs arithmetic and bitwise
                  operations.
                </p>
              ),
            },
            {
              id: "notes",
              label: "Notes",
              content: (
                <p className="text-sm text-ink-muted">
                  Keep technical terms in English for accurate revision.
                </p>
              ),
            },
          ]}
        />
      </Card>

      <Card className="flex flex-col items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold text-ink">Modal Dialog</h2>
          <p className="text-sm text-ink-muted">
            Native <code className="font-mono text-xs">&lt;dialog&gt;</code>{" "}
            modal with Esc close, backdrop click-outside, and automatic focus
            return.
          </p>
        </div>

        <Button variant="primary" onClick={() => setModalOpen(true)}>
          Open Settings Modal
        </Button>

        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Workspace settings"
          description="Update your display preferences for this prototype session."
          footer={
            <>
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => setModalOpen(false)}>
                Save changes
              </Button>
            </>
          }
        >
          <TextField
            label="Display name"
            defaultValue="Aarav Kulkarni"
            helperText="Shown in the sidebar profile card."
          />
        </Modal>
      </Card>
    </div>
  );
}
