import DashboardLayout from "../../layouts/DashboardLayout";

function StaffPage() {
  return (
    <DashboardLayout
      role="Staff"
      title="Today's Schedule"
    >
      <div className="card">
        <div className="card-header">
          <h2>Transport Schedule</h2>
        </div>

        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Artist</th>
                <th>From</th>
                <th>To</th>
                <th>Drivers</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              <tr>
                <td>14:30</td>
                <td>Flo Rida</td>
                <td>Airport</td>
                <td>Hotel</td>
                <td>Alex, Andrei, Robert</td>
                <td>
                  <span className="status status-ready">
                    Ready
                  </span>
                </td>
              </tr>

              <tr>
                <td>17:45</td>
                <td>Artist Example</td>
                <td>Hotel</td>
                <td>Festival</td>
                <td>Daniel</td>
                <td>
                  <span className="status status-pending">
                    Waiting
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default StaffPage;