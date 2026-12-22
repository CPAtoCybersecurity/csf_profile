import React, { useState, useRef } from 'react';
import { UserPlus, Edit, Trash2, Save, X, Upload, Download } from 'lucide-react';
import Papa from 'papaparse';
import toast from 'react-hot-toast';
import useUserStore from '../stores/userStore';
import { escapeCSVValue } from '../utils/sanitize';
import { DEMO_SEED_SOURCE } from '../utils/assessmentScope';
import PageHeader from '../components/ui/PageHeader';
import { confirmAction } from '../components/ui/confirm';

const UserManagement = () => {
  const users = useUserStore((state) => state.users);
  const addUser = useUserStore((state) => state.addUser);
  const updateUser = useUserStore((state) => state.updateUser);
  const deleteUser = useUserStore((state) => state.deleteUser);
  const importUsers = useUserStore((state) => state.importUsers);

  const [formData, setFormData] = useState({
    id: null,
    name: '',
    title: '',
    email: ''
  });
  const [editMode, setEditMode] = useState(false);
  const [errors, setErrors] = useState({});

  // File input ref for CSV import
  const fileInputRef = useRef(null);

  // Handle CSV import
  const handleImportCSV = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const csvText = e.target.result;
      Papa.parse(csvText, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          // Transform CSV data to user format
          const importedUsers = results.data
            .filter(row => row["User"] || row["Name"] || row["name"])
            .map(row => ({
              name: row["User"] || row["Name"] || row["name"],
              title: row["Title"] || row["title"] || "Employee",
              email: row["Email"] || row["email"] || createEmail(row["User"] || row["Name"] || row["name"])
            }));

          if (importedUsers.length > 0) {
            importUsers(importedUsers);
            toast.success(`Imported ${importedUsers.length} users`);
          } else {
            toast.error('No valid users found in CSV');
          }
        },
        error: (error) => {
          console.error('Error parsing imported CSV:', error);
          toast.error('Error parsing the imported CSV file');
        }
      });
    };
    reader.readAsText(file);

    // Reset the file input
    event.target.value = null;
  };

  // Helper function to create email addresses
  const createEmail = (name) => {
    if (!name) return '';
    const formattedName = name.toLowerCase().replace(/\s+/g, '.');
    return `${formattedName}@almasecurity.com`;
  };

  // Handle CSV export
  const handleExportCSV = () => {
    const csvData = users.map(user => ({
      'User': escapeCSVValue(user.name),
      'Title': escapeCSVValue(user.title),
      'Email': escapeCSVValue(user.email)
    }));

    const csv = Papa.unparse(csvData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'users_export.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Users exported to CSV');
  };

  // Form validation
  const validateForm = () => {
    const newErrors = {};

    if (!formData.name.trim()) {
      newErrors.name = 'Name is required';
    }

    if (!formData.title.trim()) {
      newErrors.title = 'Title is required';
    }

    if (!formData.email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'Email is invalid';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Handle form input changes
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value
    });
  };

  // Handle form submission
  const handleSubmit = (e) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    if (editMode) {
      updateUser(formData.id, formData);
      toast.success('User updated');
    } else {
      addUser({
        name: formData.name,
        title: formData.title,
        email: formData.email
      });
      toast.success('User added');
    }

    resetForm();
  };

  // Handle edit user
  const handleEdit = (user) => {
    setFormData(user);
    setEditMode(true);
  };

  // Handle delete user. Shipped demo (Alma) users delete WITHOUT the
  // confirmation prompt (issue #299) — they are fictional example data and
  // clearing them is routine; a fresh install re-seeds them. The guard is a
  // strict positive match on the seed brand so a real user can never lose
  // the confirm.
  const handleDelete = async (id) => {
    const user = users.find(u => u.id === id);
    const isDemoUser = user?.seedSource === DEMO_SEED_SOURCE;
    if (isDemoUser || await confirmAction({
      title: `Delete ${user?.name || 'this user'}?`,
      message: 'Records they own or are assigned to stay, without an owner. This cannot be undone.'
    })) {
      deleteUser(id);
      toast.success(isDemoUser ? 'Demo user removed' : 'User deleted');
    }
  };

  // Reset form
  const resetForm = () => {
    setFormData({
      id: null,
      name: '',
      title: '',
      email: ''
    });
    setEditMode(false);
    setErrors({});
  };

  return (
    <div className="page">
      <PageHeader title="Users" description="People you can assign as owners, assessors and stakeholders. These are records, not logins." />

      {/* User Form */}
      <div className="card mb-6">
        <h2 className="text-lg font-semibold mb-4">
          {editMode ? 'Edit user' : 'Add a user'}
        </h2>

        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="form-label" htmlFor="user-name">Name</label>
              <input
                type="text"
                id="user-name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                className={`field w-full ${errors.name ? 'border-red-500' : ''}`}
                placeholder="Enter full name"
              />
              {errors.name && (
                <p className="text-red-600 text-xs mt-1">{errors.name}</p>
              )}
            </div>

            <div>
              <label className="form-label" htmlFor="user-title">Title</label>
              <input
                type="text"
                id="user-title"
                name="title"
                value={formData.title}
                onChange={handleChange}
                className={`field w-full ${errors.title ? 'border-red-500' : ''}`}
                placeholder="Enter job title"
              />
              {errors.title && (
                <p className="text-red-600 text-xs mt-1">{errors.title}</p>
              )}
            </div>

            <div>
              <label className="form-label" htmlFor="user-email">Email</label>
              <input
                type="email"
                id="user-email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                className={`field w-full ${errors.email ? 'border-red-500' : ''}`}
                placeholder="Enter email address"
              />
              {errors.email && (
                <p className="text-red-600 text-xs mt-1">{errors.email}</p>
              )}
            </div>
          </div>

          <div className="flex gap-2 mt-4">
            <button
              type="submit"
              className="btn-terminal btn-terminal-primary"
            >
              {editMode ? <Save size={16} /> : <UserPlus size={16} />}
              {editMode ? 'Save Changes' : 'Add User'}
            </button>

            {editMode && (
              <button
                type="button"
                onClick={resetForm}
                className="btn-terminal"
              >
                <X size={16} />
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Users Table */}
      <div className="card overflow-x-auto" style={{ padding: 0 }}>
        <div className="flex justify-between items-center p-4 border-b">
          <h2 className="text-lg font-semibold">All users</h2>
          <div className="flex gap-2">
            <input
              type="file"
              accept=".csv"
              ref={fileInputRef}
              onChange={handleImportCSV}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current.click()}
              className="btn-terminal"
              title="Import users from CSV"
            >
              <Upload size={16} />
              Import CSV
            </button>
            <button
              onClick={handleExportCSV}
              className="btn-terminal"
              title="Export users to CSV"
            >
              <Download size={16} />
              Export CSV
            </button>
          </div>
        </div>
        <table className="table-professional min-w-full">
          <thead>
            <tr>
              <th className="p-3 text-left text-xs font-medium text-gray-500">Name</th>
              <th className="p-3 text-left text-xs font-medium text-gray-500">Title</th>
              <th className="p-3 text-left text-xs font-medium text-gray-500">Email</th>
              <th className="p-3 text-left text-xs font-medium text-gray-500">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {users.length > 0 ? (
              users.map((user) => (
                <tr key={user.id} className="hover:bg-gray-50:bg-gray-700">
                  <td className="p-3 text-sm">
                    {user.name}
                    {user.seedSource === DEMO_SEED_SOURCE && (
                      <span
                        className="badge badge-neutral ml-1"
                        title="Shipped example user — part of the Alma Security demo assessment"
                      >
                        Demo
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-sm">{user.title}</td>
                  <td className="p-3 text-sm">{user.email}</td>
                  <td className="p-3 text-sm">
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleEdit(user)}
                        className="btn-icon"
                        title="Edit"
                      >
                        <Edit size={16} />
                      </button>
                      <button
                        onClick={() => handleDelete(user.id)}
                        className="btn-icon btn-icon-danger"
                        title="Delete"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="4" className="p-3 text-center text-sm text-gray-500">
                  No users found. Add a new user to get started.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default UserManagement;
