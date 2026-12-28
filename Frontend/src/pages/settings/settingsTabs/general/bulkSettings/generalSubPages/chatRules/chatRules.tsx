import "./chatRules.css";
import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { AntiChatSpamRule } from "./antiChatSpamRules/ruleTypes";
import { AntiChatSpamRules } from "./antiChatSpamRules/antiChatSpamRules";
import { loadAntiChatSpamRules, saveAntiChatSpamRule } from "../../../../../../../utils/rulesAPI";
import { ModalWarn } from "../../../../../../../components/notificationsModal/warningModal";

interface ChatRulesProps {
    showError: (message: string) => void;
    showSave: (message: string) => void;
}

export function ChatRules({
    showError,
    showSave
}: ChatRulesProps) {
    const [rules, setRules] = useState<AntiChatSpamRule[]>([]);
    const [showRuleCreator, setShowRuleCreator] = useState(false);
    const [editingIndex, setEditingIndex] = useState<number | null>(null);
    const [confirmDelete, setConfirmDelete] = useState<{
        index: number;
        ruleName: string;
    } | null>(null);


    const openAddRule = () => {
        setEditingIndex(null);
        setShowRuleCreator(true);
    };

    const openEditRule = (index: number) => {
        setEditingIndex(index);
        setShowRuleCreator(true);
    };

    const saveRule = (rule: AntiChatSpamRule) => {

        if (editingIndex === null) {

            setRules([...rules, rule]);

        } else {

            const updated = [...rules];

            updated[editingIndex] = rule;

            setRules(updated);

        }


        setShowRuleCreator(false);


        void saveAntiChatSpamRule(rule)

            .then(() => {

                showSave(
                    `Rule "${rule.ruleName}" was saved successfully.`
                );

            })

            .catch((error) => {

                console.error(
                    "Failed to save rule:",
                    error
                );

                showError(
                    "Failed to save rule."
                );

            });

    };

    useEffect(() => {
        void (async () => {
            const initialRules = await loadAntiChatSpamRules();
            setRules(initialRules);
        })();
    }, []);


    function getRuleSummary(rule: AntiChatSpamRule) {
        const status = rule.enabled ? "enabled" : "disabled";

        return (
            <div className="rsm-list">
                <ul>
                    <li>Your "{rule.ruleName}" rule is {status}.</li>
                    <li>It will check the amount of messages a player has sent over the last {rule.AmountLastMins} minutes.</li>
                    <li>
                        It will check if {rule.ViolationRateExceeds} or more messages are sent in that time, or the same message has been sent more than {rule.SameMessageMoreThan} times
                    </li>
                    <li>
                        It will {rule.Action.toLowerCase()} the player with the message "{rule.Message}" after {rule.MaxViolationsBeforeAction} violations have occurred.
                    </li>
                </ul>
            </div>
        );
    }

    return (
        <div className="rsm-settings">

            <div className="rsm-section">
                <div className="rsm-topper">
                    <button className="btn btn-primary" onClick={openAddRule}>
                        Add Rule
                    </button>
                </div>
            </div>

            {/* RULE LIST */}
            {rules.map((rule, index) => (
                <div key={index} className="rsm-section">
                    <div className="rsm-section-header">
                        <div>{`Rule ${index + 1}`}: {rule.ruleName}
                        </div>
                    </div>

                    <div className="rule-grid">
                        <div>{getRuleSummary(rule)}</div>
                        <div className="rsm-inline">
                            <button
                                className="btn btn-secondary"
                                onClick={() => openEditRule(index)}
                            >
                                Edit
                            </button>

                            <button
                                className="btn btn-del"
                                onClick={() => {
                                    const ruleObj: any = rule as any;
                                    const ruleName = ruleObj?.ruleName
                                        ? String(ruleObj.ruleName)
                                        : `Rule ${index + 1}`;

                                    setConfirmDelete({ index, ruleName });
                                }}
                            >
                                Delete
                            </button>
                        </div>
                    </div>
                </div>
            ))}

            {/* POPUP MODAL */}
            {showRuleCreator && (
                <AntiChatSpamRules
                    initialRule={editingIndex !== null ? rules[editingIndex] : null}
                    onSave={saveRule}
                    onClose={() => setShowRuleCreator(false)}
                />
            )}

            {confirmDelete && createPortal(
                <ModalWarn
                    title="Delete Rule"
                    message={`Are you sure you want to delete "${confirmDelete.ruleName}"?`}
                    confirmLabel="Delete"
                    cancelLabel="Cancel"
                    onCancel={() => setConfirmDelete(null)}
                    onConfirm={async () => {
                        const idx = confirmDelete.index;
                        const ruleObj: any = rules[idx] as any;
                        const fileName: string | null = ruleObj?.fileName ?? null;

                        setConfirmDelete(null);

                        if (fileName && (window as any).rules?.delete) {
                            try {
                                await (window as any).rules.delete(String(fileName));

                                const initialRules = await loadAntiChatSpamRules();
                                setRules(initialRules);

                                showSave("Rule deleted successfully.");

                            } catch (err) {
                                console.error("Failed to delete rule:", err);
                                showError("Failed to delete rule.");
                            }

                            return;
                        }

                        showError(
                            "There was an issue deleting this rule. " +
                            "The rule could not be removed automatically."
                        );
                    }}
                />,
                document.body
            )}


        </div>
    );
}

