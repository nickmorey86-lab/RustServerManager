import { createPortal } from "react-dom";


// -------------------------------------------------------
// PROPS
// -------------------------------------------------------

interface FrameworkSwitchDataModalProps {
    frameworkName: "Carbon" | "uMod/Oxide";
    destinationName: "Carbon" | "uMod/Oxide";

    onPreserve: () => void;
    onRemove: () => void;
    onClose: () => void;
}


// -------------------------------------------------------
// FRAMEWORK SWITCH DATA MODAL
// -------------------------------------------------------

export function FrameworkSwitchDataModal({
    frameworkName,
    destinationName,
    onPreserve,
    onRemove,
    onClose
}: FrameworkSwitchDataModalProps) {

    return createPortal(

        <div
            className="rsm-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="framework-switch-data-title"
            onMouseDown={(e) => {

                if (e.target === e.currentTarget) {
                    onClose();
                }

            }}
        >

            <div className="rsm-modal">

                {/* -----------------------------------------
                    HEADER
                ----------------------------------------- */}

                <div className="rsm-modal-header">

                    <h3 id="framework-switch-data-title">
                        Preserve {frameworkName} Data?
                    </h3>

                    <button
                        type="button"
                        className="btn btn-del"
                        onClick={onClose}
                        aria-label="Cancel framework switch"
                    >
                        ✕
                    </button>

                </div>


                {/* -----------------------------------------
                    CONTENT
                ----------------------------------------- */}

                <div className="rsm-warn-body">

                    <p>
                        Would you like to preserve your existing
                        {" "}{frameworkName} plugins, configuration and data?
                    </p>

                    <p>
                        <strong>Yes, Preserve Data:</strong>
                        {" "}
                        Back up your existing files and transfer
                        compatible plugins, configuration and data
                        to {destinationName}.
                    </p>

                    <p>
                        <strong>Plugin Compatibility:</strong>
                        {" "}
                        Some plugins may depend on features specific
                        to {frameworkName} and may not work with
                        {destinationName}. An alternative plugin version
                        may be required.
                    </p>

                    <p>
                        <strong>No, Remove Data:</strong>
                        {" "}
                        Remove the old framework's plugins,
                        configuration and data. This cannot be undone
                        without a separate backup.
                    </p>

                    <p>
                        Your Rust server configuration, admins,
                        whitelist and player data will remain untouched.
                    </p>

                </div>


                {/* -----------------------------------------
                    FOOTER
                ----------------------------------------- */}

                <div className="rsm-modal-footer">

                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={onPreserve}
                    >
                        Yes, Preserve Data
                    </button>

                    <button
                        type="button"
                        className="btn btn-del"
                        onClick={onRemove}
                    >
                        No, Remove Data
                    </button>

                </div>

            </div>

        </div>,

        document.body

    );

}