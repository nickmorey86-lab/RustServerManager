import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import type { ServerMessage } from "./MessageType";

import { ModalError } from "../../../../../components/notificationsModal/errorModal";


// -------------------------------------------------------
// PROPS
// -------------------------------------------------------


interface MessageModalProps {

    initialMessage: ServerMessage | null;

    onSave: (message: ServerMessage) => void;

    onClose: () => void;

}


// -------------------------------------------------------
// ADD / EDIT SERVER MESSAGE MODAL
// -------------------------------------------------------


export function EditMessageModal({
    initialMessage,
    onSave,
    onClose
}: MessageModalProps) {


    // ---------------------------------------------------
    // MESSAGE STATE
    // ---------------------------------------------------


    const [message, setMessage] =
        useState<ServerMessage>(
            initialMessage || {
                messageName: "",
                id: crypto.randomUUID(),
                enable: true,
                sayWhat: "",
                everyMins: 0
            }
        );


    const [validationError, setValidationError] =
        useState<string | null>(null);


    // ---------------------------------------------------
    // LOAD EXISTING MESSAGE
    // ---------------------------------------------------


    useEffect(() => {


        if (!initialMessage) {
            return;
        }


        setMessage(initialMessage);


    }, [initialMessage]);


    // ---------------------------------------------------
    // UPDATE MESSAGE
    // ---------------------------------------------------


    const update = (
        changes: Partial<ServerMessage>
    ) => {


        setMessage(current => ({

            ...current,

            ...changes

        }));


    };


    // ---------------------------------------------------
    // VALIDATE REQUIRED FIELDS
    // ---------------------------------------------------


    const getMissingFields = (): string[] => {


        const missing: string[] = [];


        // Preserve existing behaviour:
        // required fields are checked only when enabled.


        if (message.enable) {


            if (!message.messageName.trim()) {

                missing.push("Message name");

            }


            if (!message.sayWhat.trim()) {

                missing.push("Message text");

            }


            if (
                !Number.isFinite(message.everyMins) ||
                message.everyMins <= 0
            ) {

                missing.push("Frequency in minutes");

            }


        }


        return missing;


    };


    // ---------------------------------------------------
    // SAVE MESSAGE
    // ---------------------------------------------------


    const handleSave = () => {


        const missing =
            getMissingFields();


        if (missing.length > 0) {


            setValidationError(
                `Cannot save message. Missing required fields:\n- ${missing.join("\n- ")}`
            );


            return;


        }


        onSave(message);


    };


    // ---------------------------------------------------
    // MODAL
    // ---------------------------------------------------


    return createPortal(

        <div className="rsm-modal-backdrop">


            <div className="rsm-functional-modal">


                {/* -----------------------------------------
                    HEADER
                ----------------------------------------- */}


                <section className="rsm-section">


                    <div className="rsm-modal-header">


                        <h3>
                            {initialMessage
                                ? "Edit Message"
                                : "Add Message"}
                        </h3>


                        <button
                            type="button"
                            className="btn btn-del"
                            onClick={onClose}
                            aria-label="Close message editor"
                        >
                            ✕
                        </button>


                    </div>


                </section>


                {/* -----------------------------------------
                    MESSAGE CONFIGURATION
                ----------------------------------------- */}


                <section className="rsm-section">


                    {/* ENABLE MESSAGE */}

                    <div className="rsm-field">


                        <label className="rsm-checkbox-row">


                            <input
                                type="checkbox"
                                checked={message.enable}
                                onChange={(e) =>
                                    update({
                                        enable: e.target.checked
                                    })
                                }
                            />


                            Enable Message


                        </label>


                    </div>


                    {/* MESSAGE NAME */}

                    <div className="rsm-field">


                        <label>Message Name</label>


                        <input
                            type="text"
                            value={message.messageName}
                            onChange={(e) =>
                                update({
                                    messageName: e.target.value
                                })
                            }
                            placeholder="Enter a message name"
                        />


                    </div>


                    {/* MESSAGE TEXT */}

                    <div className="rsm-field">


                        <label>Message Text</label>


                        <textarea
                            className="rsm-textarea"
                            rows={4}
                            value={message.sayWhat}
                            onChange={(e) =>
                                update({
                                    sayWhat: e.target.value
                                })
                            }
                            placeholder="Enter the message to display in server chat"
                        />


                    </div>


                    {/* MESSAGE FREQUENCY */}

                    <div className="rsm-field">


                        <label>Message Frequency</label>


                        <div className="rsm-inline">


                            <input
                                type="number"
                                className="rsm-number-input"
                                min={1}
                                step={1}
                                value={message.everyMins}
                                onChange={(e) =>
                                    update({
                                        everyMins:
                                            Number(e.target.value)
                                    })
                                }
                                aria-label="Message frequency in minutes"
                            />


                            <span>minutes</span>


                        </div>


                    </div>


                </section>


                {/* -----------------------------------------
                    FOOTER
                ----------------------------------------- */}


                <div className="rsm-footer">


                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleSave}
                    >

                        Save Message

                    </button>


                </div>


            </div>


            {/* -----------------------------------------
                VALIDATION ERROR
            ----------------------------------------- */}


            {validationError && (

                <ModalError
                    message={validationError}
                    onClose={() =>
                        setValidationError(null)
                    }
                    zIndex={10001}
                />

            )}


        </div>,

        document.body

    );

}