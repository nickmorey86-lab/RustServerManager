import type {
    FrameworkStatus
} from "../frameworkInstaller";


// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

interface FrameworkOverviewProps {
    status: FrameworkStatus | null;
    loading: boolean;
    error: string | null;
    onRefresh: () => Promise<void>;
}


// -------------------------------------------------------
// FRAMEWORK OVERVIEW
// -------------------------------------------------------

export function FrameworkOverview({
    status,
    loading,
    error,
    onRefresh
}: FrameworkOverviewProps) {


    // ---------------------------------------------------
    // FRAMEWORK DISPLAY NAME
    // ---------------------------------------------------

    const getFrameworkName = (): string => {

        if (!status) {
            return "Unknown";
        }

        switch (status.framework) {

            case "vanilla":
                return "Vanilla Rust";

            case "carbon":
                return "Carbon";

            case "umod":
                return "uMod / Oxide";

            case "conflict":
                return "Framework Conflict";

            case "incomplete":
                return "Incomplete Installation";

            case "missing":
                return "Rust Not Installed";

            default:
                return "Unknown";

        }

    };


    // ---------------------------------------------------
    // PAGE
    // ---------------------------------------------------

    return (

        <section className="rsm-section">

            <div className="rsm-section-header">
                Framework Overview
            </div>


            <div className="rsm-help-text">

                Manage the installation, updates and switching
                of your Rust server framework.

            </div>


            {/* DETECTION LOADING */}

            {loading && (

                <div className="rsm-help-text">
                    Detecting installed framework...
                </div>

            )}


            {/* DETECTION ERROR */}

            {!loading && error && (

                <div className="rsm-help-text">
                    Framework detection failed: {error}
                </div>

            )}


            {/* FRAMEWORK STATUS */}

            {!loading && !error && status && (

                <>

                    <div className="rsm-help-text">

                        <strong>Detected Framework:</strong>{" "}
                        {getFrameworkName()}

                    </div>


                    <div className="rsm-help-text">

                        <strong>Status:</strong>{" "}
                        {status.message}

                    </div>


                    <div className="rsm-help-text">

                        <strong>Server Directory:</strong>{" "}
                        {status.serverPath}

                    </div>

                </>

            )}

            {/* REFRESH FRAMEWORK DETECTION */}

            <div className="rsm-topper">

                <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void onRefresh()}
                    disabled={loading}
                >
                    {loading ? "Detecting..." : "Refresh Detection"}
                </button>

            </div>

        </section>



    );

}