import "./antiChatSpamRules.css";
import { AntiChatSpamRule } from "./ruleTypes";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ModalError } from "../../../../../../../../components/notificationsModal/errorModal";

interface Props {
    initialRule: AntiChatSpamRule | null;
    onSave: (rule: AntiChatSpamRule) => void;
    onClose: () => void;
}

export function AntiChatSpamRules({ initialRule, onSave, onClose }: Props) {

    const [rule, setRule] = useState<AntiChatSpamRule>(
        initialRule || {
            ruleName: "",
            enabled: true,
            AmountLastMins: "",
            ViolationRateExceeds: "",
            SameMessageMoreThan: "",
            MaxViolationsBeforeAction: "",
            Action: "Warn",
            Message: ""
        }
    );

    useEffect(() => {
        if (!initialRule) return;
        setRule(initialRule);
    }, [initialRule]);

    const [validationError, setValidationError] = useState<string | null>(null);


    const update = (updates: Partial<AntiChatSpamRule>) => {
        setRule({ ...rule, ...updates });
    };

    const getMissingFields = () => {

        const missing: string[] = [];

        if (!rule.ruleName.trim()) missing.push("Rule name");
        if (!rule.AmountLastMins || rule.AmountLastMins.trim() === "") missing.push("Amount last mins");
        if (!rule.ViolationRateExceeds || rule.ViolationRateExceeds.trim() === "") missing.push("Violation rate exceeds");
        if (!rule.SameMessageMoreThan || rule.SameMessageMoreThan.trim() === "") missing.push("Same message more than");
        if (!rule.MaxViolationsBeforeAction || rule.MaxViolationsBeforeAction.trim() === "") missing.push("Max violations before action");
        if (!rule.Message.trim()) missing.push("Message");

        return missing;
    };

    return createPortal(
        <div className="rsm-modal-backdrop">
            <div className="rsm-functional-modal">
                <section className="rsm-section">
                    <div className="rsm-modal-header">
                        <h3>
                            {initialRule ? "Edit Rule" : "Add Rule"}
                        </h3>

                        <button
                            type="button"
                            className="btn btn-del"
                            onClick={onClose}
                        >
                            ✕
                        </button>
                    </div>
                </section>

                {/* -----------------------------------------
                    RULE CONFIGURATION
                ----------------------------------------- */}

                <section className="rsm-section">

                    {/* -------------------------------------
                        ENABLE RULE
                    ------------------------------------- */}

                    <div className="rsm-field">

                        <label className="rsm-checkbox-row">

                            <input
                                type="checkbox"
                                checked={rule.enabled}
                                onChange={(e) =>
                                    update({
                                        enabled: e.target.checked
                                    })
                                }
                            />

                            Enable Rule

                        </label>

                    </div>


                    {/* -------------------------------------
                        RULE NAME AND ACTION
                    ------------------------------------- */}

                    <div className="rsm-section-grid">

                        {/* RULE NAME */}

                        <div className="rsm-field">

                            <label>Rule Name</label>

                            <input
                                type="text"
                                value={rule.ruleName}
                                onChange={(e) =>
                                    update({
                                        ruleName: e.target.value
                                    })
                                }
                                placeholder="Enter a rule name"
                            />

                        </div>


                        {/* ACTION */}

                        <div className="rsm-field">

                            <label>Action</label>

                            <select
                                value={rule.Action}
                                onChange={(e) =>
                                    update({
                                        Action:
                                            e.target.value as AntiChatSpamRule["Action"]
                                    })
                                }
                            >

                                <option value="Warn">Warn</option>
                                <option value="Mute">Mute</option>
                                <option value="Kick">Kick</option>
                                <option value="Ban">Ban</option>

                            </select>

                        </div>

                    </div>


                    {/* -------------------------------------
                        RULE CONDITIONS AND MESSAGE
                    ------------------------------------- */}

                    <div className="rsm-section-grid chat-rule-details">

                        {/* LEFT COLUMN: CONDITIONS */}

                        <div className="rsm-field">

                            <div className="rsm-section-title">
                                Rule Conditions
                            </div>


                            <div className="rsm-setting-stack">

                                {/* MESSAGE TIME WINDOW */}

                                <div className="chat-rule-condition">

                                    <label>
                                        Check messages sent within last
                                    </label>

                                    <input
                                        type="number"
                                        className="rsm-number-input"
                                        min={1}
                                        value={rule.AmountLastMins}
                                        onChange={(e) =>
                                            update({
                                                AmountLastMins: e.target.value
                                            })
                                        }
                                        aria-label="Message time window"
                                    />

                                    <span>minutes.</span>

                                </div>


                                {/* MESSAGE RATE */}

                                <div className="chat-rule-condition">

                                    <label>
                                        Violation when message rate exceeds
                                    </label>

                                    <input
                                        type="number"
                                        className="rsm-number-input"
                                        min={1}
                                        value={rule.ViolationRateExceeds}
                                        onChange={(e) =>
                                            update({
                                                ViolationRateExceeds: e.target.value
                                            })
                                        }
                                        aria-label="Message rate threshold"
                                    />

                                    <span>per minute.</span>

                                </div>


                                {/* REPEATED MESSAGES */}

                                <div className="chat-rule-condition">

                                    <label>
                                        Violation when message repeated more than
                                    </label>

                                    <input
                                        type="number"
                                        className="rsm-number-input"
                                        min={1}
                                        value={rule.SameMessageMoreThan}
                                        onChange={(e) =>
                                            update({
                                                SameMessageMoreThan: e.target.value
                                            })
                                        }
                                        aria-label="Repeated message threshold"
                                    />

                                    <span>times.</span>

                                </div>


                                {/* MAXIMUM VIOLATIONS */}

                                <div className="chat-rule-condition">

                                    <label>
                                        Take action after
                                    </label>

                                    <input
                                        type="number"
                                        className="rsm-number-input"
                                        min={1}
                                        value={rule.MaxViolationsBeforeAction}
                                        onChange={(e) =>
                                            update({
                                                MaxViolationsBeforeAction:
                                                    e.target.value
                                            })
                                        }
                                        aria-label="Maximum violations before action"
                                    />

                                    <span>violations.</span>

                                </div>

                            </div>

                        </div>


                        {/* RIGHT COLUMN: PLAYER MESSAGE */}

                        <div className="rsm-field">

                            <div className="rsm-section-title">
                                Player Notification
                            </div>

                            <label>Message to Player</label>

                            <input
                                type="text"
                                value={rule.Message}
                                onChange={(e) =>
                                    update({
                                        Message: e.target.value
                                    })
                                }
                                placeholder="Enter the message shown to the player"
                            />

                            <div className="rsm-help-text">
                                This message will be used when the
                                configured action is triggered.
                            </div>

                        </div>

                    </div>

                </section>
                <div className="rsm-footer">

                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {

                            const missing = getMissingFields();

                            if (missing.length > 0) {

                                setValidationError(
                                    `Cannot save rule. Missing required fields:\n- ${missing.join("\n- ")}`
                                );

                                return;
                            }

                            onSave(rule);
                        }}
                    >
                        Save Rule
                    </button>

                </div>
                {validationError && (
                    <ModalError
                        message={validationError}
                        onClose={() => setValidationError(null)}
                        zIndex={10001}
                    />
                )}
            </div>
        </div >,
        document.body
    );
}
