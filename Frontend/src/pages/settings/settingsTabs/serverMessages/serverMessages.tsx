import "./serverMessages.css";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import type { ServerMessage } from "./serverMessagesModal/MessageType";

import {
    loadServerMessages
} from "../../../../utils/serverMessagesAPI";

import { ModalError } from "../../../../components/notificationsModal/errorModal";
import { ModalSave } from "../../../../components/notificationsModal/saveModal";
import { ModalWarn } from "../../../../components/notificationsModal/warningModal";

import { EditMessageModal } from "./serverMessagesModal/serverMessagesModal";


// -------------------------------------------------------
// SERVER MESSAGES
// -------------------------------------------------------


export function ServerMessages() {


    // ---------------------------------------------------
    // STATE
    // ---------------------------------------------------


    const [messages, setMessages] =
        useState<ServerMessage[]>([]);


    const [showMessageCreator, setShowMessageCreator] =
        useState(false);


    const [editingIndex, setEditingIndex] =
        useState<number | null>(null);


    const [errorMessage, setErrorMessage] =
        useState<string | null>(null);


    const [saveMessage, setSaveMessage] =
        useState<string | null>(null);


    const [confirmDelete, setConfirmDelete] =
        useState<{
            index: number;
            messageName: string;
        } | null>(null);


    const [saving, setSaving] =
        useState(false);


    // ---------------------------------------------------
    // LOAD SERVER MESSAGES
    // ---------------------------------------------------


    useEffect(() => {


        let active = true;


        const loadMessages = async () => {


            try {


                const loaded =
                    await loadServerMessages();


                if (!active) {
                    return;
                }


                setMessages(loaded);


            } catch (error) {


                if (!active) {
                    return;
                }


                setErrorMessage(
                    error instanceof Error
                        ? error.message
                        : "Unable to load server messages."
                );


            }


        };


        void loadMessages();


        return () => {
            active = false;
        };


    }, []);


    // ---------------------------------------------------
    // OPEN ADD MESSAGE
    // ---------------------------------------------------


    const openAddMessage = () => {


        if (saving) {
            return;
        }


        setEditingIndex(null);
        setShowMessageCreator(true);


    };


    // ---------------------------------------------------
    // OPEN EDIT MESSAGE
    // ---------------------------------------------------


    const openEditMessage = (index: number) => {


        if (saving) {
            return;
        }


        setEditingIndex(index);
        setShowMessageCreator(true);


    };


    // ---------------------------------------------------
    // SAVE MESSAGE
    // ---------------------------------------------------


    const saveMessageItem = async (
        message: ServerMessage
    ) => {


        if (saving) {
            return;
        }


        setSaving(true);


        const updatedMessages = [...messages];


        if (editingIndex === null) {


            updatedMessages.push(message);


        } else {


            updatedMessages[editingIndex] = message;


        }


        try {


            const bridge = window.serverMessages;


            if (!bridge) {


                throw new Error(
                    "Server Messages API is unavailable."
                );


            }


            const result =
                await bridge.save(updatedMessages);


            if (!result.success) {


                throw new Error(
                    result.error ??
                    "Failed to save server messages."
                );


            }


            // Only update the UI after successful saving.


            setMessages(updatedMessages);


            setShowMessageCreator(false);
            setEditingIndex(null);


            setSaveMessage(
                `Message "${message.messageName}" was saved successfully.`
            );


        } catch (error) {


            console.error(
                "Failed to save server message:",
                error
            );


            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : "Failed to save server message."
            );


        } finally {


            setSaving(false);


        }


    };


    // ---------------------------------------------------
    // DELETE MESSAGE
    // ---------------------------------------------------


    const handleDeleteMessage = async () => {


        if (
            !confirmDelete ||
            saving
        ) {
            return;
        }


        const messageToDelete = confirmDelete;


        setSaving(true);


        const updatedMessages = messages.filter(
            (_, index) =>
                index !== messageToDelete.index
        );


        try {


            const bridge = window.serverMessages;


            if (!bridge) {


                throw new Error(
                    "Server Messages API is unavailable."
                );


            }


            const result =
                await bridge.save(updatedMessages);


            if (!result.success) {


                throw new Error(
                    result.error ??
                    "Failed to delete server message."
                );


            }


            // Only remove the message after saving succeeds.


            setMessages(updatedMessages);


            setConfirmDelete(null);


            setSaveMessage(
                `Message "${messageToDelete.messageName}" was deleted successfully.`
            );


        } catch (error) {


            console.error(
                "Failed to delete server message:",
                error
            );


            setConfirmDelete(null);


            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : "Failed to delete server message."
            );


        } finally {


            setSaving(false);


        }


    };


    // ---------------------------------------------------
    // PAGE
    // ---------------------------------------------------


    return (

        <div className="rsm-settings">


            {/* -----------------------------------------
                SERVER MESSAGES
            ----------------------------------------- */}


            <section className="rsm-section">


                <div className="rsm-section-header">

                    Server Messages

                </div>


                {/* -------------------------------------
                    ACTIONS
                ------------------------------------- */}


                <div className="rsm-topper">

                    <button
                        type="button"
                        className="btn btn-primary"
                        disabled={saving}
                        onClick={openAddMessage}
                    >

                        Add Message

                    </button>

                </div>


                {/* -------------------------------------
                    MESSAGE TABLE
                ------------------------------------- */}


                <table className="rsm-table">


                    <thead>

                        <tr>

                            <th className="cent">Name</th>

                            <th className="cent">Enabled</th>

                            <th className="cent">Message</th>

                            <th className="cent">Frequency</th>

                            <th className="cent">Actions</th>

                        </tr>

                    </thead>


                    <tbody>


                        {messages.map((message, index) => (

                            <tr key={message.id}>


                                {/* MESSAGE NAME */}

                                <td className="nowrap">
                                    {message.messageName}
                                </td>


                                {/* ENABLED */}

                                <td className="cent">
                                    {message.enable
                                        ? "Yes"
                                        : "No"}
                                </td>


                                {/* MESSAGE CONTENT */}

                                <td>
                                    {message.sayWhat}
                                </td>


                                {/* FREQUENCY */}

                                <td className="cent">
                                    {message.everyMins} min
                                </td>


                                {/* ACTIONS */}

                                <td>

                                    <div className="rsm-inline">


                                        <button
                                            type="button"
                                            className="btn btn-secondary"
                                            disabled={saving}
                                            onClick={() =>
                                                openEditMessage(index)
                                            }
                                        >

                                            Edit

                                        </button>


                                        <button
                                            type="button"
                                            className="btn btn-del"
                                            disabled={saving}
                                            onClick={() => {

                                                setConfirmDelete({

                                                    index,

                                                    messageName:
                                                        message.messageName

                                                });

                                            }}
                                        >

                                            Delete

                                        </button>


                                    </div>

                                </td>


                            </tr>

                        ))}


                        {/* EMPTY STATE */}

                        {messages.length === 0 && (

                            <tr>

                                <td colSpan={5}>

                                    No server messages configured.

                                </td>

                            </tr>

                        )}


                    </tbody>


                </table>


            </section>


            {/* -----------------------------------------
                ADD / EDIT MESSAGE MODAL
            ----------------------------------------- */}


            {showMessageCreator && (

                <EditMessageModal
                    initialMessage={
                        editingIndex !== null
                            ? messages[editingIndex]
                            : null
                    }
                    onSave={(message) => {
                        void saveMessageItem(message);
                    }}
                    onClose={() => {

                        if (!saving) {

                            setShowMessageCreator(false);
                            setEditingIndex(null);

                        }

                    }}
                />

            )}


            {/* -----------------------------------------
                ERROR NOTIFICATION
            ----------------------------------------- */}


            {errorMessage && createPortal(

                <ModalError
                    message={errorMessage}
                    onClose={() =>
                        setErrorMessage(null)
                    }
                />,

                document.body

            )}


            {/* -----------------------------------------
                SUCCESS NOTIFICATION
            ----------------------------------------- */}


            {saveMessage && createPortal(

                <ModalSave
                    title="Server Messages"
                    message={saveMessage}
                    onClose={() =>
                        setSaveMessage(null)
                    }
                />,

                document.body

            )}


            {/* -----------------------------------------
                DELETE CONFIRMATION
            ----------------------------------------- */}


            {confirmDelete && createPortal(

                <ModalWarn

                    title="Delete Message"

                    message={
                        `Are you sure you want to delete "${confirmDelete.messageName}"?`
                    }

                    confirmLabel={
                        saving
                            ? "Deleting..."
                            : "Delete"
                    }

                    cancelLabel="Cancel"

                    onCancel={() => {

                        if (!saving) {

                            setConfirmDelete(null);

                        }

                    }}

                    onConfirm={() => {

                        void handleDeleteMessage();

                    }}

                />,

                document.body

            )}


        </div>

    );

}