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

    // Keep local form in sync if the parent changes which rule is being edited
    // (important so validations/missing prompts behave correctly)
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
        <div className="rsm-overlay">

            {validationError && (
                <ModalError
                    message={validationError}
                    onClose={() => setValidationError(null)}
                    zIndex={10001}
                />
            )}
            <div className="acsr-settings">
                <section className="rsm-section">
                    <div className="rsm-section-header">
                        {initialRule ? "Edit Rule" : "Add Rule"}
                    </div>

                    <div className="rsm-section-grid">
                        <div className="rsm-field">

                            <div className="rsm-inline">
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={rule.enabled}
                                        onChange={(e) => update({ enabled: e.target.checked })}
                                        placeholder="yes"
                                    />{" "}
                                    Enable
                                </label>

                            </div>

                            <div className="rsm-inline">
                                <label>Rule Name</label>
                            </div>
                            <div className="rsm-field">
                                <input
                                    type="text"
                                    value={rule.ruleName}
                                    onChange={(e) => update({ ruleName: e.target.value })}
                                    placeholder="Enter a rule name"
                                />
                            </div>
                            <div className="ascr-grid">

                                <div className="rsm-inline">
                                    <label>Check the amount of messages sent by a player in last X minutes</label>
                                </div>
                                <div className="rsm-inline-num">
                                    <input
                                        type="number"
                                        value={rule.AmountLastMins}
                                        onChange={(e) => update({ AmountLastMins: e.target.value })}
                                    />
                                </div>



                                <div className="rsm-inline">
                                    <label>Chat violation if rate exceeds X messages/min</label>
                                </div>
                                <div className="rsm-inline-num">
                                    <input
                                        type="number"
                                        value={rule.ViolationRateExceeds}
                                        onChange={(e) => update({ ViolationRateExceeds: e.target.value })}
                                    />
                                </div>




                                <div className="rsm-inline">
                                    <label>Violation if same message sent more than X times</label>
                                </div>
                                <div className="rsm-inline-num">
                                    <input
                                        type="number"
                                        value={rule.SameMessageMoreThan}
                                        onChange={(e) => update({ SameMessageMoreThan: e.target.value })}
                                    />
                                </div>

                                <div className="rsm-inline">
                                    <label>Max violations before action</label>
                                </div>
                                <div className="rsm-inline-num">
                                    <input
                                        type="number"
                                        value={rule.MaxViolationsBeforeAction}
                                        onChange={(e) => update({ MaxViolationsBeforeAction: e.target.value })}
                                    />
                                </div>

                            </div>
                        </div>

                        <div className="rsm-field">

                            <label>Action</label>
                            <div className="rsm-field">
                                <select
                                    value={rule.Action}
                                    onChange={(e) =>
                                        update({
                                            Action: e.target.value as AntiChatSpamRule["Action"]
                                        })
                                    }
                                >
                                    <option value="Warn">Warn</option>
                                    <option value="Mute">Mute</option>
                                    <option value="Kick">Kick</option>
                                    <option value="Ban">Ban</option>

                                </select>
                            </div>
                            <label>Message to player</label>
                            <div className="rsm-field">
                                <input
                                    type="text"
                                    value={rule.Message}
                                    onChange={(e) => update({ Message: e.target.value })}
                                />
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
                                    `Cannot save rule. Missing required fields:\n- ${missing.join("\n- ")}`
                                );
                                return;
                            }
                            onSave(rule);
                        }}


                    >
                        Save Rule
                    </button>
                    <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
                </div>


            </div>

        </div>,
        document.body
    );
}
