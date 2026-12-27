// The button next to the address opens Claude's panel; so does a right-click on selected words.
chrome.sidePanel.setPanelBehavior({openPanelOnActionClick: true});
chrome.runtime.onInstalled.addListener(({reason}) => {
    chrome.contextMenus.removeAll(() => chrome.contextMenus.create({id: 'ask', title: 'Ask Claude about this', contexts: ['selection', 'page']}));
    // the welcome tour: what it is, Claude Code, the helper, the start page
    if (reason === 'install') chrome.tabs.create({url: 'welcome.html'});
});
chrome.contextMenus.onClicked.addListener((_info, tab) => {
    if (tab?.windowId >= 0) chrome.sidePanel.open({windowId: tab.windowId});
});
