import "./serverMessagesModal.css";
import { ServerMessage } from "./MessageType"
import { createPortal } from "react-dom";
import { ModalError } from "../../../../../components/notificationsModal/errorModal";
import { useState, useEffect } from "react";

interface MessageModalProps {
    initialMessage: ServerMessage | null;
    onSave: (message: ServerMessage) => void;
    onClose: () => void;
}

export function EditMessageModal({ initialMessage, onSave, onClose, }: MessageModalProps) {

    const [message, setMessage] = useState<ServerMessage>(
        initialMessage || {
            messageName: "",
            id: crypto.randomUUID(),
            enable: true,
            sayWhat: "",
            everyMins: 0,
        }
    );

    useEffect(() => {
        if (!initialMessage) return;
        setMessage(initialMessage);
    }, [initialMessage]);

    const [validationError, setValidationError] = useState<string | null>(null);

    const update = (updates: Partial<ServerMessage>) => {
        setMessage({ ...message, ...updates });
    };

    const getMissingFields = () => {

        const missing: string[] = [];


        if (message.enable) {
            if (!message.messageName.trim()) missing.push("Message name");
            if (!message.sayWhat.trim()) missing.push("Server message to add");
            if (message.everyMins <= 0) missing.push("Frequency of message in minutes");
        }

        return missing;
    };

    return createPortal(
        <div className="rsm-overlay">

            {validationError && (
                <ModalError
                    message={validationError}
                    onClose={() => setValidationError(null)}
                    zIndex={10001}
                />
            )}
            <div className="server-settings">
                <section className="rsm-section">
                    <div className="rsm-section-header">
                        {initialMessage ? "Edit Message" : "Add Message"}
                    </div>

                    <div className="server-grid">
                        <div className="rsm-field">

                            <label>Message Name</label>
                            <div className="rsm-field">
                                <input
                                    type="text"
                                    value={message.messageName}
                                    onChange={(e) => update({ messageName: e.target.value })}
                                />
                            </div>

                            <div className="rsm-inline">
                                <input
                                    type="checkbox"
                                    checked={message.enable}
                                    onChange={(e) =>
                                        update({ enable: e.target.checked })
                                    }
                                />
                                <label>Enable</label>
                            </div>

                            <label>Server message to add</label>
                            <div className="rsm-field">
                                <input
                                    type="text"
                                    value={message.sayWhat}
                                    onChange={(e) => update({ sayWhat: e.target.value })}
                                />
                            </div>

                                <label>Frequency of message (in minutes)</label>
                            <div className="rsm-inline-num">
                                <input
                                    type="number"
                                    value={message.everyMins}
                                    onChange={(e) => update({ everyMins: Number(e.target.value) })} />
                            </div>

                        </div>
                    </div>
                </section>
                <div className="rsm-footer">
                    <button
                        className="btn btn-primary"
                        onClick={() => {
                            const missing = getMissingFields();
                            if (missing.length > 0) {
                                setValidationError(
                                    `Cannot save message. Missing required fields:\n- ${missing.join("\n- ")}`
                                );
                                return;
                            }
                            onSave(message);
                        }}


                    >
                        Save Message
                    </button>
                    <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
                </div>


            </div>

        </div>,
        document.body
    );
}
