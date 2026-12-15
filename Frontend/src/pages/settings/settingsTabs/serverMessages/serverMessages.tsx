import "./serverMessages.css";
import type { ServerMessage } from "./serverMessagesModal/MessageType";
import {
    loadServerMessages,
} from "../../../../utils/serverMessagesAPI";
import { useEffect, useState } from "react";
import { ModalError } from "../../../../components/notificationsModal/errorModal";
import { ModalSave } from "../../../../components/notificationsModal/saveModal";
import { ModalWarn } from "../../../../components/notificationsModal/warningModal";
import { EditMessageModal } from "./serverMessagesModal/serverMessagesModal";

export function ServerMessages() {

    const [messages, setMessages] = useState<ServerMessage[]>([]);
    const [showMessageCreator, setShowMessageCreator] = useState(false);
    const [editingIndex, setEditingIndex] = useState<number | null>(null);

    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const closeError = () => setErrorMessage(null);
    const [saveMessage, setSaveMessage] = useState<string | null>(null);
    const closeSave = () => setSaveMessage(null);
    const [confirmDelete, setConfirmDelete] = useState<{
        index: number;
        messageName: string;
    } | null>(null);

    const openAddMessage = () => {
        setEditingIndex(null);
        setShowMessageCreator(true);
    };

    const openEditMessage = (index: number) => {
        setEditingIndex(index);
        setShowMessageCreator(true);
    };

    const saveMessageItem = async (message: ServerMessage) => {
        let updatedMessages: ServerMessage[];

        if (editingIndex === null) {
            updatedMessages = [...messages, message];
        } else {
            updatedMessages = [...messages];
            updatedMessages[editingIndex] = message;
        }

        try {
            const bridge = window.serverMessages;

            if (!bridge) {
                throw new Error("serverMessages API unavailable");
            }

            const res = await bridge.save(updatedMessages);

            if (!res.success) {
                throw new Error(res.error ?? "Failed to save messages");
            }

            setMessages(updatedMessages);
            setShowMessageCreator(false);

            setSaveMessage(
                `Message "${message.messageName}" was saved successfully.`
            );
        } catch (err) {
            console.error("Failed to save message:", err);
            setErrorMessage("Failed to save message.");
        }
    };

    useEffect(() => {
        void (async () => {
            const initialMessage = await loadServerMessages();
            setMessages(initialMessage);
        })();
    }, []);

    return (

        < div className="rsm-settings" >
            <section className="rsm-section">
                <div className="rsm-topper">
                    <button className="btn btn-primary" onClick={openAddMessage}>
                        Add/Remove server messages
                    </button>
                </div>
            </section>

            <section className="rsm-section">
                <div className="rsm-section-header">
                    Server Messages
                </div>
                <table className="rsm-table">
                    <thead>
                        <tr>
                            <th style={{ textAlign: "center" }}>Name</th>
                            <th>Enabled</th>
                            <th>Message</th>
                            <th>Frequency</th>
                            <th>Edit</th>
                            <th>Delete</th>
                        </tr>
                    </thead>

                    <tbody>
                        {messages.map((message, index) => (
                            <tr key={message.id}>
                                <td style={{ textAlign: "center", whiteSpace: "nowrap" }}>{message.messageName}</td>
                                <td style={{ textAlign: "center" }}>{message.enable ? "Yes" : "No"}</td>
                                <td>{message.sayWhat}</td>
                                <td  style={{ textAlign: "center" }}>{message.everyMins}</td>

                                <td>
                                    <button
                                        className="btn btn-secondary"
                                        onClick={() => openEditMessage(index)}
                                    >
                                        Edit
                                    </button>
                                </td>

                                <td>
                                    <button
                                        className="btn btn-del"
                                        onClick={() =>
                                            setConfirmDelete({
                                                index,
                                                messageName: message.messageName
                                            })
                                        }
                                    >
                                        Delete
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </section>



            {showMessageCreator && (
                <EditMessageModal
                    initialMessage={editingIndex !== null ? messages[editingIndex] : null}
                    onSave={saveMessageItem}
                    onClose={() => setShowMessageCreator(false)}
                />
            )}


            {errorMessage && (
                <ModalError message={errorMessage} onClose={closeError} />
            )}

            {saveMessage && (
                <ModalSave
                    title="Message Saved"
                    message={saveMessage}
                    onClose={closeSave}
                />
            )}

            {confirmDelete && (
                <ModalWarn
                    title="Delete Message"
                    message={`Are you sure you want to delete "${confirmDelete.messageName}"?`}
                    confirmLabel="Delete"
                    cancelLabel="Cancel"
                    onCancel={() => setConfirmDelete(null)}
                    onConfirm={async () => {
                        const updatedMessages = messages.filter(
                            (_, i) => i !== confirmDelete.index
                        );

                        setMessages(updatedMessages);
                        setConfirmDelete(null);

                        try {
                            const bridge = window.serverMessages;

                            if (!bridge) {
                                throw new Error("serverMessages API unavailable");
                            }

                            const res = await bridge.save(updatedMessages);

                            if (!res.success) {
                                throw new Error(res.error ?? "Failed to save messages");
                            }

                            setSaveMessage("Message deleted successfully.");
                        } catch (err) {
                            console.error("Failed to delete message:", err);
                            setErrorMessage("Failed to delete message.");
                        }
                    }}
                />
            )}



        </div>
    )
};
