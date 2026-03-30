import { useState } from 'react';
import { 
  User, 
  Bell, 
  Shield, 
  Key, 
  Database, 
  Palette,
  Save,
  CheckCircle,
  AlertCircle,
  ChevronRight,
  ExternalLink
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';

const settingsTabs = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'api', label: 'API Keys', icon: Key },
  { id: 'data', label: 'Data & Privacy', icon: Database },
  { id: 'preferences', label: 'Preferences', icon: Palette },
];

const Settings = () => {
  const [activeTab, setActiveTab] = useState('profile');
  const [saved, setSaved] = useState(false);
  
  // Profile settings
  const [profile, setProfile] = useState({
    name: 'John Doe',
    email: 'john@company.com',
    company: 'Acme Inc',
    role: 'Engineering Lead',
  });

  // Notification settings
  const [notifications, setNotifications] = useState({
    emailAlerts: true,
    testFailures: true,
    dailyReports: false,
    weeklySummary: true,
    newFeatures: true,
    marketingEmails: false,
  });

  // Security settings
  const [security, setSecurity] = useState({
    twoFactor: false,
    ssoEnabled: true,
    sessionTimeout: '30',
  });

  // Preferences
  const [preferences, setPreferences] = useState({
    theme: 'dark',
    language: 'en',
    timezone: 'UTC',
    dateFormat: 'MM/DD/YYYY',
  });

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const renderProfileSettings = () => (
    <div className="space-y-6">
      <div className="flex items-center gap-5">
        <div className="w-16 h-16 rounded-full bg-dark-surface border border-subtle flex items-center justify-center">
          <span className="text-xl font-heading font-semibold text-text-primary">JD</span>
        </div>
        <div>
          <Button variant="outline" className="border-subtle text-text-primary hover:bg-dark-surface">
            Change Avatar
          </Button>
          <p className="text-xs text-text-secondary mt-2">JPG, PNG or GIF. Max 2MB.</p>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm text-text-secondary mb-2">Full Name</label>
          <input
            type="text"
            value={profile.name}
            onChange={(e) => setProfile({ ...profile, name: e.target.value })}
            className="w-full px-4 py-2 bg-dark-primary border border-subtle rounded-lg text-text-primary focus:border-indigo-brand/50 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-sm text-text-secondary mb-2">Email</label>
          <input
            type="email"
            value={profile.email}
            onChange={(e) => setProfile({ ...profile, email: e.target.value })}
            className="w-full px-4 py-2 bg-dark-primary border border-subtle rounded-lg text-text-primary focus:border-indigo-brand/50 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-sm text-text-secondary mb-2">Company</label>
          <input
            type="text"
            value={profile.company}
            onChange={(e) => setProfile({ ...profile, company: e.target.value })}
            className="w-full px-4 py-2 bg-dark-primary border border-subtle rounded-lg text-text-primary focus:border-indigo-brand/50 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-sm text-text-secondary mb-2">Role</label>
          <input
            type="text"
            value={profile.role}
            onChange={(e) => setProfile({ ...profile, role: e.target.value })}
            className="w-full px-4 py-2 bg-dark-primary border border-subtle rounded-lg text-text-primary focus:border-indigo-brand/50 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );

  const renderNotificationSettings = () => (
    <div className="space-y-4">
      {[
        { key: 'emailAlerts', label: 'Email Alerts', description: 'Receive email notifications for important events' },
        { key: 'testFailures', label: 'Test Failure Alerts', description: 'Get notified when tests fail' },
        { key: 'dailyReports', label: 'Daily Reports', description: 'Receive daily summary of test runs' },
        { key: 'weeklySummary', label: 'Weekly Summary', description: 'Get a weekly performance summary' },
        { key: 'newFeatures', label: 'New Features', description: 'Be the first to know about new features' },
        { key: 'marketingEmails', label: 'Marketing Emails', description: 'Receive product updates and offers' },
      ].map((item) => (
        <div key={item.key} className="flex items-center justify-between p-4 bg-dark-surface/70 border border-subtle rounded-xl">
          <div>
            <p className="font-medium text-text-primary">{item.label}</p>
            <p className="text-sm text-text-secondary">{item.description}</p>
          </div>
          <Switch
            checked={notifications[item.key as keyof typeof notifications]}
            onCheckedChange={(checked) => 
              setNotifications({ ...notifications, [item.key]: checked })
            }
          />
        </div>
      ))}
    </div>
  );

  const renderSecuritySettings = () => (
    <div className="space-y-6">
      <div className="p-4 bg-dark-surface/70 border border-subtle rounded-xl">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="font-medium text-text-primary">Two-Factor Authentication</p>
            <p className="text-sm text-text-secondary">Add an extra layer of security to your account</p>
          </div>
          <Switch
            checked={security.twoFactor}
            onCheckedChange={(checked) => setSecurity({ ...security, twoFactor: checked })}
          />
        </div>
        {!security.twoFactor && (
          <Button variant="outline" className="border-subtle text-text-primary hover:bg-dark-surface">
            Enable 2FA
          </Button>
        )}
      </div>

      <div className="p-4 bg-dark-surface/70 border border-subtle rounded-xl">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="font-medium text-text-primary">Single Sign-On (SSO)</p>
            <p className="text-sm text-text-secondary">Connect your identity provider</p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-success/10 text-success border border-success/10">
            <CheckCircle className="w-3.5 h-3.5" />
            Connected
          </span>
        </div>
        <Button variant="outline" className="border-subtle text-text-primary hover:bg-dark-surface">
          Manage SSO
        </Button>
      </div>

      <div className="p-4 bg-dark-surface/70 border border-subtle rounded-xl">
        <div className="mb-4">
          <p className="font-medium text-text-primary">Session Timeout</p>
          <p className="text-sm text-text-secondary">Automatically log out after period of inactivity</p>
        </div>
        <select
          value={security.sessionTimeout}
          onChange={(e) => setSecurity({ ...security, sessionTimeout: e.target.value })}
          className="px-4 py-2 bg-dark-primary border border-subtle rounded-lg text-text-primary focus:border-indigo-brand/50 focus:outline-none"
        >
          <option value="15">15 minutes</option>
          <option value="30">30 minutes</option>
          <option value="60">1 hour</option>
          <option value="120">2 hours</option>
          <option value="never">Never</option>
        </select>
      </div>

      <div className="p-4 border border-error/30 rounded-xl">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-error flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-error">Danger Zone</p>
            <p className="text-sm text-text-secondary mb-3">
              Once you delete your account, there is no going back. Please be certain.
            </p>
            <Button variant="outline" className="border-error text-error hover:bg-error/10">
              Delete Account
            </Button>
          </div>
        </div>
      </div>
    </div>
  );

  const renderAPISettings = () => (
    <div className="space-y-6">
      <div className="p-4 bg-dark-surface/70 border border-subtle rounded-xl">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="font-medium text-text-primary">API Keys</p>
            <p className="text-sm text-text-secondary">Manage your API keys for programmatic access</p>
          </div>
          <Button className="bg-indigo-brand hover:bg-indigo-brand/90 text-white">
            Generate New Key
          </Button>
        </div>
        
        <div className="space-y-3">
          {[
            { name: 'Production Key', key: 'af_live_••••••••••••••••', created: '2024-03-01', lastUsed: '2 hours ago' },
            { name: 'Development Key', key: 'af_dev_••••••••••••••••', created: '2024-02-15', lastUsed: '1 day ago' },
          ].map((apiKey, index) => (
            <div key={index} className="flex items-center justify-between p-3 bg-dark-primary rounded-lg">
              <div>
                <p className="font-medium text-text-primary">{apiKey.name}</p>
                <p className="font-mono text-sm text-text-secondary">{apiKey.key}</p>
                <p className="text-xs text-text-secondary/70 mt-1">
                  Created {apiKey.created} • Last used {apiKey.lastUsed}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" className="border-subtle text-text-primary hover:bg-dark-surface">
                  Copy
                </Button>
                <Button variant="outline" size="sm" className="border-error text-error hover:bg-error/10">
                  Revoke
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="p-4 bg-dark-surface/70 border border-subtle rounded-xl">
        <p className="font-medium text-text-primary mb-2">Webhook URL</p>
        <p className="text-sm text-text-secondary mb-3">
          Configure a webhook to receive real-time test results
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="https://your-app.com/webhook"
            className="flex-1 px-4 py-2 bg-dark-primary border border-subtle rounded-lg text-text-primary placeholder:text-text-secondary/50 focus:border-indigo-brand/50 focus:outline-none"
          />
          <Button variant="outline" className="border-subtle text-text-primary hover:bg-dark-surface">
            Save
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <ExternalLink className="w-4 h-4 text-indigo-brand" />
        <a href="#" className="text-sm text-indigo-brand hover:text-text-primary">
          View API Documentation
        </a>
      </div>
    </div>
  );

  const renderDataSettings = () => (
    <div className="space-y-6">
      <div className="p-4 bg-dark-surface/70 border border-subtle rounded-xl">
        <p className="font-medium text-text-primary mb-2">Data Retention</p>
        <p className="text-sm text-text-secondary mb-3">
          How long to keep test run data and logs
        </p>
        <select className="w-full px-4 py-2 bg-dark-primary border border-subtle rounded-lg text-text-primary focus:border-indigo-brand/50 focus:outline-none">
          <option>30 days</option>
          <option>90 days</option>
          <option>1 year</option>
          <option>Forever</option>
        </select>
      </div>

      <div className="p-4 bg-dark-surface/70 border border-subtle rounded-xl">
        <p className="font-medium text-text-primary mb-4">Export Data</p>
        <div className="space-y-3">
          {[
            { label: 'Test Runs', description: 'All test execution history' },
            { label: 'Evaluations', description: 'Evaluation results and scores' },
            { label: 'Agent Configurations', description: 'All agent settings and prompts' },
          ].map((item) => (
            <div key={item.label} className="flex items-center justify-between">
              <div>
                <p className="text-text-primary">{item.label}</p>
                <p className="text-xs text-text-secondary">{item.description}</p>
              </div>
              <Button variant="outline" size="sm" className="border-subtle text-text-primary hover:bg-dark-surface">
                Export
              </Button>
            </div>
          ))}
        </div>
      </div>

      <div className="p-4 border border-error/30 rounded-xl">
        <p className="font-medium text-error mb-2">Delete All Data</p>
        <p className="text-sm text-text-secondary mb-3">
          This will permanently delete all your test runs, evaluations, and agent configurations.
        </p>
        <Button variant="outline" className="border-error text-error hover:bg-error/10">
          Delete All Data
        </Button>
      </div>
    </div>
  );

  const renderPreferenceSettings = () => (
    <div className="space-y-6">
      <div className="p-4 bg-dark-surface/70 border border-subtle rounded-xl">
        <p className="font-medium text-text-primary mb-2">Theme</p>
        <div className="flex gap-3">
          {['light', 'dark', 'system'].map((theme) => (
            <button
              key={theme}
              onClick={() => setPreferences({ ...preferences, theme })}
              className={`flex-1 py-3 px-4 rounded-lg border capitalize transition-colors ${
                preferences.theme === theme
                  ? 'border-indigo-brand bg-indigo-brand/10 text-indigo-brand'
                  : 'border-subtle text-text-secondary hover:text-text-primary'
              }`}
            >
              {theme}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 bg-dark-surface/70 border border-subtle rounded-xl">
        <p className="font-medium text-text-primary mb-2">Language</p>
        <select
          value={preferences.language}
          onChange={(e) => setPreferences({ ...preferences, language: e.target.value })}
          className="w-full px-4 py-2 bg-dark-primary border border-subtle rounded-lg text-text-primary focus:border-indigo-brand/50 focus:outline-none"
        >
          <option value="en">English</option>
          <option value="es">Spanish</option>
          <option value="fr">French</option>
          <option value="de">German</option>
          <option value="zh">Chinese</option>
          <option value="ja">Japanese</option>
        </select>
      </div>

      <div className="p-4 bg-dark-surface/70 border border-subtle rounded-xl">
        <p className="font-medium text-text-primary mb-2">Timezone</p>
        <select
          value={preferences.timezone}
          onChange={(e) => setPreferences({ ...preferences, timezone: e.target.value })}
          className="w-full px-4 py-2 bg-dark-primary border border-subtle rounded-lg text-text-primary focus:border-indigo-brand/50 focus:outline-none"
        >
          <option value="UTC">UTC</option>
          <option value="America/New_York">Eastern Time (ET)</option>
          <option value="America/Chicago">Central Time (CT)</option>
          <option value="America/Denver">Mountain Time (MT)</option>
          <option value="America/Los_Angeles">Pacific Time (PT)</option>
          <option value="Europe/London">London (GMT)</option>
          <option value="Europe/Paris">Paris (CET)</option>
          <option value="Asia/Tokyo">Tokyo (JST)</option>
        </select>
      </div>

      <div className="p-4 bg-dark-surface/50 rounded-xl">
        <p className="font-medium text-text-primary mb-2">Date Format</p>
        <select
          value={preferences.dateFormat}
          onChange={(e) => setPreferences({ ...preferences, dateFormat: e.target.value })}
          className="w-full px-4 py-2 bg-dark-primary border border-subtle rounded-lg text-text-primary focus:border-indigo-brand/50 focus:outline-none"
        >
          <option value="MM/DD/YYYY">MM/DD/YYYY</option>
          <option value="DD/MM/YYYY">DD/MM/YYYY</option>
          <option value="YYYY-MM-DD">YYYY-MM-DD</option>
        </select>
      </div>
    </div>
  );

  const renderContent = () => {
    switch (activeTab) {
      case 'profile':
        return renderProfileSettings();
      case 'notifications':
        return renderNotificationSettings();
      case 'security':
        return renderSecuritySettings();
      case 'api':
        return renderAPISettings();
      case 'data':
        return renderDataSettings();
      case 'preferences':
        return renderPreferenceSettings();
      default:
        return renderProfileSettings();
    }
  };

  return (
      <div className="p-4 lg:p-5">
      {/* Header */}
      <div className="mb-6">
        <h1 className="font-heading text-[1.55rem] lg:text-[1.8rem] font-semibold tracking-[-0.035em] text-text-primary">Settings</h1>
        <p className="text-[13px] text-text-secondary mt-0.5">Manage your account and preferences</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar */}
        <div className="lg:w-60 flex-shrink-0">
          <nav className="space-y-1">
            {settingsTabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all ${
                    activeTab === tab.id
                      ? 'bg-dark-surface text-text-primary border border-subtle'
                      : 'text-text-secondary hover:bg-dark-surface hover:text-text-primary'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[13px] font-medium">{tab.label}</span>
                  {activeTab === tab.id && <ChevronRight className="w-4 h-4 ml-auto text-text-secondary" />}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Content */}
        <div className="flex-1">
          <div className="card-surface p-5">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-heading text-lg font-semibold text-text-primary">
                {settingsTabs.find((t) => t.id === activeTab)?.label}
              </h2>
              <Button
                onClick={handleSave}
                className="bg-indigo-brand hover:bg-indigo-brand/90 text-white"
              >
                {saved ? (
                  <>
                    <CheckCircle className="w-4 h-4 mr-2" />
                    Saved
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 mr-2" />
                    Save Changes
                  </>
                )}
              </Button>
            </div>
            {renderContent()}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;
