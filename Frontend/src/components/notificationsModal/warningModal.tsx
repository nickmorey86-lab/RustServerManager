import type { ReactNode } from "react";

export function ModalWarn(props: {
    title?: string;
    message: ReactNode;
    onConfirm: () => void;
    onCancel: () => void;
    confirmLabel?: string;
    cancelLabel?: string;
    zIndex?: number;
}) {
    const {
        title = "Warning",
        message,
        onConfirm,
        onCancel,
        confirmLabel = "Delete",
        cancelLabel = "Cancel",
        zIndex
    } = props;

    return (
        <div
            className="rsm-modal-backdrop"
            style={zIndex !== undefined ? { zIndex } : undefined}
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onCancel();
            }}
            role="dialog"
            aria-modal="true"
        >
            <div className="rsm-modal">
                <div className="rsm-modal-header">
                    <h3>{title}</h3>
                    <button className="btn btn-del" onClick={onCancel} type="button">
                        ✕
                    </button>
                </div>

                <div className="rsm-warn-body">{message}</div>

                <div className="rsm-modal-footer">
                    <button
                        className="btn btn-secondary"
                        onClick={onCancel}
                        type="button"
                    >
                        {cancelLabel}
                    </button>

                    <button
                        className="btn btn-del"
                        onClick={onConfirm}
                        type="button"
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}

